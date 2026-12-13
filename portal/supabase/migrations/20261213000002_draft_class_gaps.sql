-- Closes small gaps around draft classes and an old function. Run this in the Supabase SQL
-- Editor BEFORE merging the matching app change. Everything here also works with the current
-- app (it already saves classes through save_class_with_images()).

-- ---------------------------------------------------------------------------
-- 1. Reactions follow the thread they're on: a student can't read or add reactions on the
--    question thread of a class that is still a draft (the threads and posts rules already
--    hide it; a subquery here goes through those same rules).
-- ---------------------------------------------------------------------------
drop policy "members read reactions" on public.reactions;
create policy "members read reactions" on public.reactions for select to authenticated
  using (public.is_active_member() and (
    (thread_id is not null and exists (select 1 from public.threads t where t.id = thread_id))
    or (post_id is not null and exists (select 1 from public.posts p where p.id = post_id))));
drop policy "members add own reactions" on public.reactions;
create policy "members add own reactions" on public.reactions for insert to authenticated
  with check (public.is_active_member() and user_id = (select auth.uid()) and (
    (thread_id is not null and exists (select 1 from public.threads t where t.id = thread_id))
    or (post_id is not null and exists (select 1 from public.posts p where p.id = post_id))));

-- ---------------------------------------------------------------------------
-- 2. Homework can be ticked only once its class is published (as with "I've reviewed this
--    class").
-- ---------------------------------------------------------------------------
drop policy "add own homework status" on public.homework_status;
create policy "add own homework status" on public.homework_status for insert to authenticated
  with check (public.is_active_member() and user_id = (select auth.uid()) and exists (
    select 1 from public.homework h join public.classes c on c.id = h.class_id
     where h.id = homework_id and c.status = 'published'));

-- ---------------------------------------------------------------------------
-- 3. post_in_thread() runs with the owner's rights (a rule on posts can't query posts itself),
--    so it now checks the caller itself: an active member, and a thread they may see.
-- ---------------------------------------------------------------------------
create or replace function public.post_in_thread(p_post bigint, p_thread bigint) returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_active_member() and exists (
    select 1
      from public.posts p
      join public.threads t on t.id = p.thread_id
     where p.id = p_post and p.thread_id = p_thread
       and (not t.is_class_thread
            or public.is_admin()
            or exists (select 1 from public.classes c where c.id = t.class_id and c.status = 'published')));
$$;
revoke execute on function public.post_in_thread(bigint, bigint) from public, anon;
grant execute on function public.post_in_thread(bigint, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- 4. save_class() is no longer used: the portal saves classes with save_class_with_images().
-- ---------------------------------------------------------------------------
drop function if exists public.save_class(bigint, int, date, text, text, text, jsonb, jsonb);
