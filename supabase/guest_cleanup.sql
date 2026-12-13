-- Run once in Supabase SQL Editor to remove anonymous guest accounts
-- (and their related app data) after seven days from account creation.
create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
  'san-quiz-delete-expired-guests',
  '*/15 * * * *',
  $$
    delete from auth.users
    where is_anonymous is true
      and created_at < now() - interval '7 days';
  $$
);
