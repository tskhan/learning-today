-- Counts done in the database, two trigger fixes and a few indexes. Run this in the Supabase SQL
-- Editor BEFORE merging the matching app change. Everything here also works with the current app
-- (the new functions are extra, and thread_activity() without arguments stays).

-- ---------------------------------------------------------------------------
-- 1. Counts for the admin pages, added up in the database. The pages used to fetch every review
--    and homework tick and count them in the app, and the Data API returns at most 1,000 rows,
--    so the counts would quietly stop growing as the batch grew. Server only.
-- ---------------------------------------------------------------------------
create function public.admin_member_counts()
returns table (user_id uuid, reviewed int, done int)
language sql stable set search_path = ''
as $$
  select p.id,
         (select count(*)::int from public.class_reviews r where r.user_id = p.id),
         (select count(*)::int from public.homework_status s where s.user_id = p.id)
    from public.profiles p;
$$;
revoke execute on function public.admin_member_counts() from public, anon, authenticated;
grant execute on function public.admin_member_counts() to service_role;

create function public.admin_class_handin_counts()
returns table (class_id bigint, done int)
language sql stable set search_path = ''
as $$
  select h.class_id, count(s.*)::int
    from public.homework h
    left join public.homework_status s on s.homework_id = h.id
   group by h.class_id;
$$;
revoke execute on function public.admin_class_handin_counts() from public, anon, authenticated;
grant execute on function public.admin_class_handin_counts() to service_role;

-- ---------------------------------------------------------------------------
-- 1b. Email addresses for given members, and the account for an address, in one query each.
--     Addresses live in auth.users, which only these server-only functions read; the portal
--     used to page through every account (one call per member for reply emails). Server only.
-- ---------------------------------------------------------------------------
create function public.user_emails(p_ids uuid[])
returns table (id uuid, email text)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text from auth.users u where u.id = any (p_ids) and u.email is not null;
$$;
revoke execute on function public.user_emails(uuid[]) from public, anon, authenticated;
grant execute on function public.user_emails(uuid[]) to service_role;

create function public.user_id_by_email(p_email text)
returns uuid
language sql stable security definer set search_path = ''
as $$
  select u.id from auth.users u where lower(u.email) = lower(btrim(p_email)) limit 1;
$$;
revoke execute on function public.user_id_by_email(text) from public, anon, authenticated;
grant execute on function public.user_id_by_email(text) to service_role;

-- ---------------------------------------------------------------------------
-- 2. Unread counts for just the discussions on screen (the Discussions page shows 50 at a time),
--    instead of every discussion there is. Same answer as thread_activity() for those ids.
-- ---------------------------------------------------------------------------
create function public.thread_activity(p_thread_ids bigint[])
returns table (thread_id bigint, unread_count int, is_new boolean)
language sql stable set search_path = ''
as $$
  with me as (
    select (select auth.uid()) as uid, p.reads_since from public.profiles p where p.id = (select auth.uid())
  ), seen as (
    select t.id, t.author_id, t.created_at, r.last_read_at,
           greatest(coalesce(r.last_read_at, '-infinity'::timestamptz), me.reads_since) as since, me.uid, me.reads_since
      from public.threads t
      cross join me
      left join public.thread_reads r on r.thread_id = t.id and r.user_id = me.uid
     where t.id = any (p_thread_ids)
  )
  select s.id,
         (select count(*)::int from public.posts p
           where p.thread_id = s.id and p.created_at > s.since and p.author_id is distinct from s.uid),
         (s.last_read_at is null and s.created_at > s.reads_since and s.author_id is distinct from s.uid)
    from seen s;
$$;
revoke execute on function public.thread_activity(bigint[]) from public, anon;
grant execute on function public.thread_activity(bigint[]) to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Changing a message's pictures (adding, swapping or removing one) marks it "edited", like
--    changing its words.
-- ---------------------------------------------------------------------------
create or replace function public.mark_edited() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_setting('portal.system_edit', true) = 'on' then
    return new;
  end if;
  if tg_table_name = 'threads' then
    if new.title is distinct from old.title or new.body_md is distinct from old.body_md or new.images is distinct from old.images then
      new.edited_at := now();
    end if;
  elsif new.body_md is distinct from old.body_md or new.images is distinct from old.images then
    new.edited_at := now();
  end if;
  return new;
end;
$$;
revoke execute on function public.mark_edited() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 4. A class's question thread belongs to the portal, not to the admin who happened to publish
--    the class: it shows as "Batch 91 Portal", that admin no longer gets a notification for every
--    question, and nobody keeps edit rights to it after stopping being an admin. Existing class
--    threads are handed over too. Admins still pin, answer and delete them.
-- ---------------------------------------------------------------------------
create or replace function public.open_class_thread() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'published' and not exists (
    select 1 from public.threads t where t.class_id = new.id and t.is_class_thread
  ) then
    insert into public.threads (author_id, title, body_md, class_id, is_class_thread)
    values (
      null,
      'Questions about Class ' || new.number,
      'Ask anything about Class ' || new.number || ': ' || new.title || '. Classmates and admins will reply here.',
      new.id,
      true
    );
  end if;
  return new;
end;
$$;
revoke execute on function public.open_class_thread() from public, anon, authenticated;

select set_config('portal.system_edit', 'on', true);
update public.threads set author_id = null where is_class_thread and author_id is not null;
select set_config('portal.system_edit', 'off', true);

drop policy "authors edit own threads" on public.threads;
create policy "authors edit own threads" on public.threads for update to authenticated
  using (public.is_active_member() and author_id = (select auth.uid()) and not is_class_thread)
  with check (author_id = (select auth.uid()) and not is_class_thread);

-- ---------------------------------------------------------------------------
-- 5. Indexes: clearing day-old rows from the two attempt logs, and general discussions that
--    mention a class (deleting a class clears their class_id).
-- ---------------------------------------------------------------------------
create index if not exists signup_attempts_time_idx on public.signup_attempts (attempted_at);
create index if not exists login_failures_time_idx on public.login_failures (attempted_at);
create index if not exists threads_class_idx on public.threads (class_id);
