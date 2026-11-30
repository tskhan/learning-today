-- Indexes for six foreign keys Supabase's performance advisor flagged. They speed up deleting a
-- class, discussion, reply or account (the database looks up the rows that point at it).
-- Safe to run any time, before or after merging: it only adds indexes, and skips any that exist.
create index if not exists class_reviews_class_idx on public.class_reviews (class_id);
create index if not exists notifications_actor_idx on public.notifications (actor_id);
create index if not exists notifications_post_idx on public.notifications (post_id);
create index if not exists notifications_thread_idx on public.notifications (thread_id);
create index if not exists thread_reads_thread_idx on public.thread_reads (thread_id);
create index if not exists threads_answer_post_idx on public.threads (answer_post_id);
