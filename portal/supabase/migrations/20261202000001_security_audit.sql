-- Security audit (30 Nov 2026).
-- Run this BEFORE merging the matching app change. It only takes away function rights nobody
-- uses and adds one table, so the current app keeps working with it (and the new app, if this
-- hasn't been run yet, still lets everyone log in: the login limit is skipped and logged).

-- ---------------------------------------------------------------------------
-- 1. Trigger functions can't be called through the Data API.
--    Supabase's security advisor flagged them as callable by visitors (anon) and members
--    (/rest/v1/rpc/...). Postgres only lets a trigger function run as a trigger, so this was
--    never exploitable, but nobody needs the right: triggers fire without it.
-- ---------------------------------------------------------------------------
revoke execute on function
  public.bump_thread_activity(),
  public.clear_ticks_without_handin(),
  public.close_class_thread(),
  public.enforce_handin(),
  public.enforce_post_rate_limit(),
  public.handle_new_user(),
  public.notify_on_reply(),
  public.open_class_thread(),
  public.rename_class_thread(),
  public.mark_edited(),
  public.stamp_published_at(),
  public.touch_updated_at()
from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- 2. is_admin() and is_active_member() are for signed-in members only.
--    Row-level security calls them for members (granted to authenticated in
--    20261123000001_explicit_grants.sql, unchanged); visitors never need them.
-- ---------------------------------------------------------------------------
revoke execute on function public.is_admin(), public.is_active_member() from public, anon;

-- ---------------------------------------------------------------------------
-- 3. Failed logins, for the login limit (lib/login-throttle.ts).
--    Only the server (secret key) uses this table; nobody else can read or write it. The email
--    is stored as a SHA-256 hash, never as text. Rows older than a day are deleted by the app.
-- ---------------------------------------------------------------------------
create table public.login_failures (
  id bigint generated always as identity primary key,
  ip text not null,
  email_hash text not null,
  attempted_at timestamptz not null default now()
);
create index login_failures_ip_idx on public.login_failures (ip, attempted_at);
alter table public.login_failures enable row level security;
revoke all on public.login_failures from public, anon, authenticated;
grant all on public.login_failures to service_role;
