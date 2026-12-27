-- Discussions: an "Exam preparation" topic, behind the Exam preparation area.
-- Run this in the Supabase SQL Editor BEFORE merging the matching app change. It also works with
-- the current app (it only allows one more topic).
alter table public.threads drop constraint threads_topic_check;
alter table public.threads add constraint threads_topic_check
  check (topic in ('General', 'Homework help', 'Exam preparation', 'Tools & setup', 'Share your work'));
