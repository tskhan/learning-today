-- Discussions: unread markers, reply notifications, and marking a reply as the answer.
-- Run this in the Supabase SQL Editor BEFORE merging the matching app change. Everything here
-- also works with the current app (it only adds tables, columns and functions).

-- ---------------------------------------------------------------------------
-- 1. Per-member settings on profiles.
--    reads_since: activity before this time counts as already read, so nobody sees every old
--      thread as "new" on the first day (existing members get the time this runs).
--    email_replies: the Profile switch for reply emails (on by default).
-- ---------------------------------------------------------------------------
alter table public.profiles add column reads_since timestamptz not null default now();
alter table public.profiles add column email_replies boolean not null default true;
grant update (email_replies) on public.profiles to authenticated;

-- ---------------------------------------------------------------------------
-- 2. When each member last read each thread. Private to the member.
-- ---------------------------------------------------------------------------
create table public.thread_reads (
  user_id uuid not null references public.profiles (id) on delete cascade,
  thread_id bigint not null references public.threads (id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, thread_id)
);
alter table public.thread_reads enable row level security;
revoke all on public.thread_reads from public, anon, authenticated;
grant select, insert, update on public.thread_reads to authenticated;
grant all on public.thread_reads to service_role;
create policy "read own markers" on public.thread_reads for select to authenticated
  using (public.is_active_member() and user_id = (select auth.uid()));
create policy "add own markers" on public.thread_reads for insert to authenticated
  with check (public.is_active_member() and user_id = (select auth.uid()));
create policy "update own markers" on public.thread_reads for update to authenticated
  using (public.is_active_member() and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Marks a thread as read now, for the signed-in member.
create function public.mark_thread_read(p_thread bigint) returns void
language sql set search_path = ''
as $$
  insert into public.thread_reads (user_id, thread_id, last_read_at)
  values ((select auth.uid()), p_thread, now())
  on conflict (user_id, thread_id) do update set last_read_at = excluded.last_read_at;
$$;
revoke execute on function public.mark_thread_read(bigint) from public, anon;
grant execute on function public.mark_thread_read(bigint) to authenticated;

-- For the signed-in member, per thread: replies by others since their last visit (or since
-- reads_since), and whether the thread itself is new to them (someone else's, never opened).
create function public.thread_activity()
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
  )
  select s.id,
         (select count(*)::int from public.posts p
           where p.thread_id = s.id and p.created_at > s.since and p.author_id is distinct from s.uid),
         (s.last_read_at is null and s.created_at > s.reads_since and s.author_id is distinct from s.uid)
    from seen s;
$$;
revoke execute on function public.thread_activity() from public, anon;
grant execute on function public.thread_activity() to authenticated;

-- ---------------------------------------------------------------------------
-- 3. Notifications: "X replied to your discussion" and "X quoted you". Made only by the trigger
--    below; members can read theirs and mark them read, nothing else.
-- ---------------------------------------------------------------------------
create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('reply', 'quote')),
  thread_id bigint not null references public.threads (id) on delete cascade,
  post_id bigint references public.posts (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index notifications_user_idx on public.notifications (user_id, read_at, created_at desc);
alter table public.notifications enable row level security;
revoke all on public.notifications from public, anon, authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant all on public.notifications to service_role;
create policy "read own notifications" on public.notifications for select to authenticated
  using (public.is_active_member() and user_id = (select auth.uid()));
create policy "mark own notifications read" on public.notifications for update to authenticated
  using (public.is_active_member() and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create function public.notify_on_reply() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  thread_author uuid;
  quoted_author uuid;
begin
  select t.author_id into thread_author from public.threads t where t.id = new.thread_id;
  if new.reply_to is not null then
    select p.author_id into quoted_author from public.posts p where p.id = new.reply_to;
  end if;
  if quoted_author is not null and quoted_author is distinct from new.author_id then
    insert into public.notifications (user_id, kind, thread_id, post_id, actor_id)
    values (quoted_author, 'quote', new.thread_id, new.id, new.author_id);
  end if;
  if thread_author is not null and thread_author is distinct from new.author_id
     and thread_author is distinct from quoted_author then
    insert into public.notifications (user_id, kind, thread_id, post_id, actor_id)
    values (thread_author, 'reply', new.thread_id, new.id, new.author_id);
  end if;
  return new;
end;
$$;
create trigger posts_notify after insert on public.posts
  for each row execute function public.notify_on_reply();

-- ---------------------------------------------------------------------------
-- 4. The reply that answered a discussion. Set only through set_thread_answer(): by the
--    discussion's author or an admin, to a reply in that discussion (or null to clear).
--    It clears by itself if the reply is deleted.
-- ---------------------------------------------------------------------------
alter table public.threads add column answer_post_id bigint references public.posts (id) on delete set null;

create function public.set_thread_answer(p_thread bigint, p_post bigint) returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.is_active_member() then
    raise exception 'NOT_ALLOWED';
  end if;
  if not exists (select 1 from public.threads t where t.id = p_thread
                  and (t.author_id = (select auth.uid()) or public.is_admin())) then
    raise exception 'NOT_ALLOWED';
  end if;
  if p_post is not null and not exists (select 1 from public.posts p where p.id = p_post and p.thread_id = p_thread) then
    raise exception 'NOT_IN_THREAD';
  end if;
  update public.threads set answer_post_id = p_post where id = p_thread;
end;
$$;
revoke execute on function public.set_thread_answer(bigint, bigint) from public, anon;
grant execute on function public.set_thread_answer(bigint, bigint) to authenticated;
