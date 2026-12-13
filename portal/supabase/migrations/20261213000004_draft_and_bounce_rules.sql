-- Draft classes and bounced addresses, enforced in the database too. Run this in the Supabase SQL
-- Editor BEFORE merging the matching app change. Everything here also works with the current app
-- (it only refuses what the app never does).

-- ---------------------------------------------------------------------------
-- 1. Homework ticks: a tick can't be moved to another homework (only its time, hand-in link and
--    note change), ticks are changed only on published classes, and classmates' ticks on a draft
--    class aren't shown to students.
-- ---------------------------------------------------------------------------
revoke update on public.homework_status from authenticated;
grant update (done_at, handin_url, note) on public.homework_status to authenticated;

drop policy "update own homework status" on public.homework_status;
create policy "update own homework status" on public.homework_status for update to authenticated
  using (public.is_active_member() and user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()) and exists (
    select 1 from public.homework h join public.classes c on c.id = h.class_id
     where h.id = homework_id and c.status = 'published'));

drop policy "members read homework status" on public.homework_status;
create policy "members read homework status" on public.homework_status for select to authenticated
  using (public.is_active_member() and (public.is_admin() or exists (
    select 1 from public.homework h join public.classes c on c.id = h.class_id
     where h.id = homework_id and c.status = 'published')));

-- ---------------------------------------------------------------------------
-- 2. A discussion can be linked only to a published class (admins: any class), so a student
--    can't find out that a draft class exists by linking to it. Read markers only for discussions
--    that exist.
-- ---------------------------------------------------------------------------
drop policy "members start threads" on public.threads;
create policy "members start threads" on public.threads for insert to authenticated
  with check (public.is_active_member() and author_id = (select auth.uid()) and (
    class_id is null or public.is_admin()
    or exists (select 1 from public.classes c where c.id = class_id and c.status = 'published')));

drop policy "add own markers" on public.thread_reads;
create policy "add own markers" on public.thread_reads for insert to authenticated
  with check (public.is_active_member() and user_id = (select auth.uid())
    and exists (select 1 from public.threads t where t.id = thread_id));

-- ---------------------------------------------------------------------------
-- 3. A member whose address bounced can't turn their emails back on (Profile already refuses;
--    this also covers the Data API). Changes made by the server (no signed-in user) aren't checked.
-- ---------------------------------------------------------------------------
create function public.keep_bounced_emails_off() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and ((new.email_new_classes and not old.email_new_classes)
       or (new.email_replies and not old.email_replies)
       or (new.email_reminders and not old.email_reminders))
     and exists (
       select 1 from public.email_problems e join auth.users u on u.id = e.user_id
        where e.user_id = new.id and e.kind = 'bounced' and e.email = lower(u.email))
  then
    raise exception 'Emails to this address bounced, so they can''t be turned back on'
      using errcode = 'check_violation';
  end if;
  return new;
end;
$$;
revoke execute on function public.keep_bounced_emails_off() from public, anon, authenticated;

create trigger profiles_keep_bounced_emails_off before update on public.profiles
  for each row execute function public.keep_bounced_emails_off();
