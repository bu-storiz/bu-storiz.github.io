-- Guest restrictions for existing San Quiz projects.
-- Run this file in Supabase SQL Editor, then enable the Auth Hook described below.

create or replace function public.is_guest_account()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce((select p.is_guest from public.profiles p where p.id = auth.uid()), false);
$$;

grant execute on function public.is_guest_account() to authenticated;

-- Guests may edit their own content, but cannot remove a topic or its quiz sections.
drop policy if exists topics_delete on public.topics;
create policy topics_delete on public.topics
for delete to authenticated
using (owner_id = auth.uid() and not public.is_banned() and not public.is_guest_account());

drop policy if exists chapters_delete on public.chapters;
create policy chapters_delete on public.chapters
for delete to authenticated
using (owner_id = auth.uid() and not public.is_banned() and not public.is_guest_account());

create or replace function public.reject_guest_quiz_delete()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.is_guest_account() then
    raise exception 'guest_delete_forbidden' using errcode = '42501';
  end if;
  return old;
end;
$$;

drop trigger if exists prevent_guest_topic_delete on public.topics;
create trigger prevent_guest_topic_delete
before delete on public.topics
for each row execute function public.reject_guest_quiz_delete();

drop trigger if exists prevent_guest_chapter_delete on public.chapters;
create trigger prevent_guest_chapter_delete
before delete on public.chapters
for each row execute function public.reject_guest_quiz_delete();
revoke all on function public.reject_guest_quiz_delete() from public, anon, authenticated;

-- Keep only a short-lived IP lock; no client role can read or write this table.
create table if not exists public.guest_signup_ip_locks (
  ip_address inet primary key,
  expires_at timestamptz not null
);

alter table public.guest_signup_ip_locks enable row level security;
revoke all on table public.guest_signup_ip_locks from public, anon, authenticated;
grant usage on schema public to supabase_auth_admin;
grant all on table public.guest_signup_ip_locks to supabase_auth_admin;

create or replace function public.hook_limit_guest_per_ip(event jsonb)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  request_ip inet;
  claimed_ip inet;
begin
  if coalesce((event->'user'->>'is_anonymous')::boolean, false) is not true then
    return '{}'::jsonb;
  end if;

  begin
    request_ip := nullif(btrim(event->'metadata'->>'ip_address'), '')::inet;
  exception when invalid_text_representation then
    request_ip := null;
  end;

  if request_ip is null then
    return jsonb_build_object('error', jsonb_build_object(
      'code', 'guest_ip_unavailable',
      'message', 'guest_ip_unavailable: Could not verify the network address for guest access.',
      'http_code', 503
    ));
  end if;

  delete from public.guest_signup_ip_locks where expires_at <= now();

  insert into public.guest_signup_ip_locks(ip_address, expires_at)
  values (request_ip, now() + interval '7 days')
  on conflict (ip_address) do update
    set expires_at = excluded.expires_at
    where public.guest_signup_ip_locks.expires_at <= now()
  returning ip_address into claimed_ip;

  if not found then
    return jsonb_build_object('error', jsonb_build_object(
      'code', 'guest_ip_limit',
      'message', 'guest_ip_limit: A guest account was already created from this network. Sign in or create a regular account.',
      'http_code', 403
    ));
  end if;

  return '{}'::jsonb;
end;
$$;

revoke all on function public.hook_limit_guest_per_ip(jsonb) from public, anon, authenticated;
grant execute on function public.hook_limit_guest_per_ip(jsonb) to supabase_auth_admin;

-- Keep account deletion and IP-lock retention aligned with the seven-day guest lifetime.
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.cleanup_expired_guests()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  delete from public.guest_signup_ip_locks where expires_at <= now();
  delete from auth.users where is_anonymous is true and created_at < now() - interval '7 days';
end;
$$;

revoke all on function public.cleanup_expired_guests() from public, anon, authenticated;

do $schedule$
declare
  existing_job record;
begin
  for existing_job in
    select jobid from cron.job where jobname = 'san-quiz-delete-expired-guests'
  loop
    perform cron.unschedule(existing_job.jobid);
  end loop;

  perform cron.schedule(
    'san-quiz-delete-expired-guests',
    '*/15 * * * *',
    'select public.cleanup_expired_guests();'
  );
end;
$schedule$;

-- In Supabase Dashboard, enable Authentication > Hooks > Before User Created
-- and select public.hook_limit_guest_per_ip as the Postgres function.
