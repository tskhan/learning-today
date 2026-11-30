-- Progress reminder emails: twice a week, to students who haven't signed in for over two days,
-- listing the classes they've reviewed and not, and homework not yet marked done.
-- Run this BEFORE merging the matching app change. It only adds two columns and a function, so the
-- current app keeps working with it.

-- ---------------------------------------------------------------------------
-- 1. The Profile switch (on by default), and when the last reminder went out (server only).
-- ---------------------------------------------------------------------------
alter table public.profiles add column email_reminders boolean not null default true;
grant update (email_reminders) on public.profiles to authenticated;
alter table public.profiles add column reminded_at timestamptz;

-- ---------------------------------------------------------------------------
-- 2. Who gets a reminder now: active students who want reminders, last signed in before
--    `inactive_before`, and not reminded since `reminded_before` (so a repeated run of the
--    scheduled job can't email anyone twice). Sign-in times live in auth.users, which only the
--    server may read, so this is for the secret key only.
-- ---------------------------------------------------------------------------
create function public.reminder_recipients(inactive_before timestamptz, reminded_before timestamptz)
returns table (id uuid, email text, full_name text, joined_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select p.id, u.email::text, p.full_name, p.joined_at
  from public.profiles p
  join auth.users u on u.id = p.id
  where p.status = 'active'
    and p.role = 'student'
    and p.email_reminders
    and u.email is not null
    and coalesce(u.last_sign_in_at, u.created_at) < inactive_before
    and (p.reminded_at is null or p.reminded_at < reminded_before)
  order by p.joined_at;
$$;
revoke all on function public.reminder_recipients(timestamptz, timestamptz) from public, anon, authenticated;
grant execute on function public.reminder_recipients(timestamptz, timestamptz) to service_role;
