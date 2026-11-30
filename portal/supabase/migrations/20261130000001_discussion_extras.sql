-- Discussions: topics, reactions and @mention notifications.
-- Run this in the Supabase SQL Editor BEFORE merging the matching app change. Everything here
-- also works with the current app (it only adds a column, a table and a notification kind).

-- ---------------------------------------------------------------------------
-- 1. A topic for each discussion, from a fixed list; General by default (existing ones too).
-- ---------------------------------------------------------------------------
alter table public.threads add column topic text not null default 'General'
  constraint threads_topic_check check (topic in ('General', 'Homework help', 'Tools & setup', 'Share your work'));
grant insert (topic), update (topic) on public.threads to authenticated;

-- ---------------------------------------------------------------------------
-- 2. Reactions: one of five emoji on a discussion's opening post or on a reply, once per member
--    per emoji. Members see everyone's; each adds and removes only their own.
-- ---------------------------------------------------------------------------
create table public.reactions (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  thread_id bigint references public.threads (id) on delete cascade,
  post_id bigint references public.posts (id) on delete cascade,
  emoji text not null check (emoji in ('👍', '❤️', '😂', '🙏', '💡')),
  created_at timestamptz not null default now(),
  constraint reactions_one_target check ((thread_id is null) <> (post_id is null))
);
create unique index reactions_once_on_thread on public.reactions (user_id, thread_id, emoji) where thread_id is not null;
create unique index reactions_once_on_post on public.reactions (user_id, post_id, emoji) where post_id is not null;
create index reactions_post_idx on public.reactions (post_id);
create index reactions_thread_idx on public.reactions (thread_id);
alter table public.reactions enable row level security;
revoke all on public.reactions from public, anon, authenticated;
grant select, delete on public.reactions to authenticated;
grant insert (thread_id, post_id, emoji) on public.reactions to authenticated;
grant all on public.reactions to service_role;
create policy "members read reactions" on public.reactions for select to authenticated
  using (public.is_active_member());
create policy "members add own reactions" on public.reactions for insert to authenticated
  with check (public.is_active_member() and user_id = (select auth.uid()));
create policy "members remove own reactions" on public.reactions for delete to authenticated
  using (public.is_active_member() and user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------
-- 3. "X mentioned you": a third kind of notification, made by the portal's server when a
--    message names a classmate with @Their Name.
-- ---------------------------------------------------------------------------
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check (kind in ('reply', 'quote', 'mention'));
