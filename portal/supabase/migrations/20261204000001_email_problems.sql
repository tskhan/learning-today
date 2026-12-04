-- Email problems: when Resend reports that an email to a member bounced for good, or that the
-- member marked one as spam, the portal turns that member's emails off and records it here, so
-- Admin → Members can show it. Run this BEFORE merging the matching app change (it only adds a
-- table, so the current app keeps working).

create table public.email_problems (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  -- The address that failed: if an admin later changes the member's email, the note no longer applies.
  email text not null,
  kind text not null check (kind in ('bounced', 'complained')),
  detail text check (detail is null or char_length(detail) <= 500),
  reported_at timestamptz not null default now()
);

-- Only the server (secret key) reads and writes it: members can't see each other's email problems.
alter table public.email_problems enable row level security;
revoke all on public.email_problems from public, anon, authenticated;
grant all on public.email_problems to service_role;
