create or replace function public.update_my_nickname(p_nickname text) returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_banned() then raise exception 'forbidden'; end if;
  update public.profiles set nickname=left(trim(coalesce(p_nickname,'')),40) where id=auth.uid();
end $$;

create or replace function public.reset_my_progress() returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_banned() then raise exception 'forbidden'; end if;
  delete from public.attempts where owner_id=auth.uid();
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'forbidden'; end if;
  delete from auth.users where id=auth.uid();
end $$;

create or replace function public.admin_set_ads(p_uid uuid,p_disabled boolean) returns void
language plpgsql security definer set search_path=public as $$
begin
  perform public.admin_guard();
  update public.profiles set ads_disabled=p_disabled
  where id=p_uid and (role<>'admin' or id=auth.uid());
end $$;

-- Restore the standard PostgREST grants when tables were created manually in SQL Editor.
grant usage on schema public to anon, authenticated;
grant select on public.announcements, public.app_config to anon, authenticated;
grant select, insert, update, delete on public.profiles, public.topics, public.chapters, public.questions, public.attempts, public.answer_log, public.reports to authenticated;
grant usage, select on all sequences in schema public to authenticated;
grant execute on all functions in schema public to anon, authenticated;

-- Question/chapter editing permissions for existing deployments.
drop policy if exists topics_insert on public.topics;
create policy topics_insert on public.topics for insert to authenticated with check(owner_id=auth.uid() and not public.is_banned());
drop policy if exists chapters_insert on public.chapters;
create policy chapters_insert on public.chapters for insert to authenticated with check(owner_id=auth.uid() and not public.is_banned());
drop policy if exists questions_insert on public.questions;
create policy questions_insert on public.questions for insert to authenticated with check(owner_id=auth.uid() and not public.is_banned());
