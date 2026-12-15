create table public.profiles (id uuid primary key references auth.users on delete cascade,email text,nickname text not null default '',role text not null default 'user' check(role in ('user','vip','admin')),is_guest boolean not null default false,banned boolean not null default false,ban_reason text,ads_disabled boolean not null default false,max_topics int check(max_topics is null or max_topics>=0),created_at timestamptz not null default now());
create unique index profiles_single_admin on public.profiles(role) where role='admin';
create table public.announcements(id int primary key default 1 check(id=1),body text not null default '',active boolean not null default false,duration_minutes integer not null default 10 check (duration_minutes > 0),updated_at timestamptz not null default now()); insert into public.announcements(id) values(1);
create table public.app_config(id int primary key default 1 check(id=1),force_reload_at timestamptz); insert into public.app_config(id) values(1);
create table public.reports(id uuid primary key default gen_random_uuid(),created_at timestamptz not null default now(),user_id uuid not null default auth.uid(),reporter text,topic_name text,question_id text,question_text text,message text not null check(char_length(message) between 1 and 1000),resolved boolean not null default false);
create table public.topics(id text primary key,owner_id uuid not null default auth.uid() references auth.users on delete cascade,name text not null,chapter_count int not null default 0,question_count int not null default 0,created_at bigint not null);
create index topics_owner on public.topics(owner_id,created_at desc);
create table public.chapters(id text primary key,topic_id text not null references public.topics on delete cascade,owner_id uuid not null default auth.uid() references auth.users on delete cascade,name text not null,ord int not null,question_count int not null default 0);
create index chapters_topic on public.chapters(topic_id,ord);
create table public.questions(id text primary key,topic_id text not null references public.topics on delete cascade,chapter_id text not null references public.chapters on delete cascade,owner_id uuid not null default auth.uid() references auth.users on delete cascade,source_id text not null,ord int not null,body text not null,image text,options jsonb not null,is_multiple boolean not null default false,is_difficult boolean not null default false);
create index questions_topic on public.questions(topic_id); create index questions_chapter on public.questions(chapter_id,ord);
create table public.attempts(id text primary key,owner_id uuid not null default auth.uid() references auth.users on delete cascade,topic_id text not null references public.topics on delete cascade,chapter_id text,mode text not null check(mode in('learning','exam','difficult','mistakes')),status text not null default 'in_progress' check(status in('in_progress','finished')),started_at bigint not null,finished_at bigint,question_ids jsonb not null,current_index int not null default 0,answers jsonb not null default '{}'::jsonb,total int not null default 0,correct int not null default 0);
create index attempts_owner on public.attempts(owner_id,status,started_at desc);
create table public.answer_log(id bigint generated always as identity primary key,owner_id uuid not null default auth.uid() references auth.users on delete cascade,attempt_id text not null references public.attempts on delete cascade,topic_id text not null references public.topics on delete cascade,chapter_id text,question_id text not null,mode text not null,selected jsonb not null,is_correct boolean not null,answered_at bigint not null);
create index answer_log_owner_topic on public.answer_log(owner_id,topic_id); create index answer_log_attempt on public.answer_log(attempt_id);
create or replace function public.admin_email() returns text language sql immutable as $$ select lower('djsanchess2005@gmail.com') $$;
create or replace function public.is_admin() returns boolean language sql security definer stable set search_path=public as $$ select exists(select 1 from public.profiles p where p.id=auth.uid() and p.role='admin') and lower(coalesce(auth.jwt()->>'email',''))=public.admin_email() $$;
create or replace function public.is_banned() returns boolean language sql security definer stable set search_path=public as $$ select coalesce((select banned from public.profiles where id=auth.uid()),false) $$;
create or replace function public.is_guest_account() returns boolean language sql security definer stable set search_path=public as $$ select coalesce((select is_guest from public.profiles where id=auth.uid()),false) $$;
create or replace function public.topic_limit(uid uuid) returns int language plpgsql security definer stable set search_path=public as $$ declare p public.profiles; begin select * into p from public.profiles where id=uid; if not found then return 0; end if; if p.role='admin' then return null; end if; if p.is_guest then return 1; end if; if p.role='vip' then return p.max_topics; end if; return coalesce(p.max_topics,10); end $$;
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$ declare is_adm boolean:=lower(coalesce(new.email,''))=public.admin_email(); begin insert into public.profiles(id,email,nickname,role,is_guest,max_topics) values(new.id,new.email,left(coalesce(nullif(trim(new.raw_user_meta_data->>'nickname'),''),split_part(coalesce(new.email,''),'@',1)),40),case when is_adm then 'admin' else 'user' end,coalesce(new.is_anonymous,false),case when is_adm then null else 10 end); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
alter table public.profiles enable row level security; alter table public.announcements enable row level security; alter table public.app_config enable row level security; alter table public.reports enable row level security; alter table public.topics enable row level security; alter table public.chapters enable row level security; alter table public.questions enable row level security; alter table public.attempts enable row level security; alter table public.answer_log enable row level security;
create policy profiles_select on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin()); create policy ann_select on public.announcements for select to anon,authenticated using(true); create policy cfg_select on public.app_config for select to anon,authenticated using(true);
create policy reports_insert on public.reports for insert to authenticated with check(resolved=false and user_id=auth.uid() and not public.is_banned()); create policy reports_admin_select on public.reports for select to authenticated using(public.is_admin()); create policy reports_admin_update on public.reports for update to authenticated using(public.is_admin()) with check(public.is_admin()); create policy reports_admin_delete on public.reports for delete to authenticated using(public.is_admin());
do $$ declare t text; guest_delete_guard text; begin foreach t in array array['topics','chapters','questions'] loop execute format('create policy %I on public.%I for select to authenticated using(owner_id=(select auth.uid()) and not (select public.is_banned()))',t||'_select',t); execute format('create policy %I on public.%I for insert to authenticated with check(owner_id=auth.uid() and not public.is_banned())',t||'_insert',t); execute format('create policy %I on public.%I for update to authenticated using(owner_id=auth.uid() and not public.is_banned()) with check(owner_id=auth.uid() and not public.is_banned())',t||'_update',t); guest_delete_guard:=case when t in ('topics','chapters') then ' and not public.is_guest_account()' else '' end; execute format('create policy %I on public.%I for delete to authenticated using(owner_id=auth.uid() and not public.is_banned()%s)',t||'_delete',t,guest_delete_guard); end loop; end $$;
create policy attempts_all on public.attempts for all to authenticated using(owner_id=auth.uid() and not public.is_banned()) with check(owner_id=auth.uid() and not public.is_banned()); create policy answer_log_all on public.answer_log for all to authenticated using(owner_id=auth.uid() and not public.is_banned()) with check(owner_id=auth.uid() and not public.is_banned());
create or replace function public.import_topic(p_topic jsonb,p_chapters jsonb,p_questions jsonb,p_replace text default null) returns void language plpgsql security definer set search_path=public as $$ declare uid uuid:=auth.uid(); lim int; cnt int; guest boolean; c jsonb; q jsonb; begin if uid is null or public.is_banned() then raise exception 'forbidden'; end if; if jsonb_array_length(p_questions)>5000 then raise exception 'too_large'; end if; if p_replace is not null then delete from public.topics where id=p_replace and owner_id=uid; end if; lim:=public.topic_limit(uid); select count(*) into cnt from public.topics where owner_id=uid; if lim is not null and cnt>=lim then select is_guest into guest from public.profiles where id=uid; if coalesce(guest,false) then raise exception 'topic_limit_guest'; else raise exception 'topic_limit'; end if; end if; insert into public.topics(id,owner_id,name,chapter_count,question_count,created_at) values(p_topic->>'id',uid,p_topic->>'name',jsonb_array_length(p_chapters),jsonb_array_length(p_questions),(p_topic->>'created_at')::bigint); for c in select value from jsonb_array_elements(p_chapters) loop insert into public.chapters(id,topic_id,owner_id,name,ord,question_count) values(c->>'id',p_topic->>'id',uid,c->>'name',(c->>'ord')::int,(c->>'question_count')::int); end loop; for q in select value from jsonb_array_elements(p_questions) loop insert into public.questions(id,topic_id,chapter_id,owner_id,source_id,ord,body,image,options,is_multiple,is_difficult) values(q->>'id',p_topic->>'id',q->>'chapter_id',uid,q->>'source_id',(q->>'ord')::int,q->>'body',q->>'image',q->'options',coalesce((q->>'is_multiple')::boolean,false),coalesce((q->>'is_difficult')::boolean,false)); end loop; end $$;
create or replace function public.save_answer(p_attempt text,p_question text,p_selected jsonb,p_correct boolean,p_answered_at bigint) returns void language plpgsql security definer set search_path=public as $$ declare a public.attempts; next_answers jsonb; begin select * into a from public.attempts where id=p_attempt and owner_id=auth.uid() for update; if not found or a.status<>'in_progress' or public.is_banned() then raise exception 'forbidden'; end if; next_answers:=jsonb_set(a.answers,array[p_question],jsonb_build_object('selected',p_selected,'correct',p_correct)); update public.attempts set answers=next_answers,total=(select count(*) from jsonb_object_keys(next_answers)),correct=(select count(*) from jsonb_each(next_answers) where value->>'correct'='true') where id=p_attempt; delete from public.answer_log where owner_id=auth.uid() and attempt_id=p_attempt and question_id=p_question; insert into public.answer_log(owner_id,attempt_id,topic_id,chapter_id,question_id,mode,selected,is_correct,answered_at) values(auth.uid(),p_attempt,a.topic_id,a.chapter_id,p_question,a.mode,p_selected,p_correct,p_answered_at); end $$;
create or replace function public.my_mistake_ids() returns table(question_id text) language sql security definer set search_path=public as $$ select distinct question_id from public.answer_log where owner_id=auth.uid() and not is_correct $$;
create or replace function public.my_topic_progress() returns table(topic_id text,answered bigint,correct bigint,mistakes bigint) language sql security definer set search_path=public as $$ select topic_id,count(*),count(*) filter(where is_correct),count(*) filter(where not is_correct) from public.answer_log where owner_id=auth.uid() group by topic_id $$;
create or replace function public.admin_guard() returns void language plpgsql security definer set search_path=public as $$ begin if not public.is_admin() then raise exception 'forbidden'; end if; end $$;
create or replace function public.admin_list_users() returns table(id uuid,email text,nickname text,role text,is_guest boolean,banned boolean,ban_reason text,ads_disabled boolean,max_topics int,created_at timestamptz,topic_count bigint) language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); return query select p.id,p.email,p.nickname,p.role,p.is_guest,p.banned,p.ban_reason,p.ads_disabled,p.max_topics,p.created_at,(select count(*) from public.topics t where t.owner_id=p.id) from public.profiles p order by p.created_at desc; end $$;
create or replace function public.admin_set_ads(p_uid uuid,p_disabled boolean) returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); update public.profiles set ads_disabled=p_disabled where id=p_uid and (role<>'admin' or id=auth.uid()); end $$;
create or replace function public.admin_set_limit(p_uid uuid,p_limit int) returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); if p_limit<0 then raise exception 'invalid_limit'; end if; update public.profiles set max_topics=p_limit where id=p_uid and role<>'admin' and not is_guest; end $$;
create or replace function public.admin_set_vip(p_uid uuid,p_enabled boolean,p_limit int default 100) returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); if p_limit<1 then raise exception 'invalid_limit'; end if; update public.profiles set role=case when p_enabled then 'vip' else 'user' end,ads_disabled=p_enabled,max_topics=case when p_enabled then p_limit else 10 end where id=p_uid and role<>'admin' and not is_guest; end $$;
create or replace function public.admin_ban(p_uid uuid,p_banned boolean,p_reason text default null) returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); update public.profiles set banned=p_banned,ban_reason=case when p_banned then left(coalesce(p_reason,''),500) else null end where id=p_uid and (role<>'admin' or id=auth.uid()); end $$;
create or replace function public.admin_announcement(p_body text,p_active boolean) returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); update public.announcements set body=left(coalesce(p_body,''),500),active=p_active,duration_minutes=10,updated_at=now() where id=1; end $$;
create or replace function public.publish_announcement(p_body text, p_duration_minutes integer)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  published public.announcements%rowtype;
begin
  perform public.admin_guard();
  if p_duration_minutes is null or p_duration_minutes < 1
     or p_body is null or p_body !~ '[^[:space:]]' or char_length(p_body) > 500 then
    raise exception 'invalid_announcement' using errcode = '22023';
  end if;
  update public.announcements
    set body = btrim(p_body), active = true, updated_at = clock_timestamp(),
        duration_minutes = p_duration_minutes
    where id = 1 returning * into strict published;
  return to_jsonb(published);
end $$;
revoke all on function public.publish_announcement(text, integer) from public, anon;
grant execute on function public.publish_announcement(text, integer) to authenticated;
create or replace function public.admin_force_reload() returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); update public.app_config set force_reload_at=now() where id=1; end $$;
create or replace function public.admin_delete_report(p_id uuid) returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); delete from public.reports where id=p_id; end $$;
create or replace function public.admin_clear_resolved_reports() returns void language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); delete from public.reports where resolved; end $$;
create or replace function public.admin_list_reports() returns setof public.reports language plpgsql security definer set search_path=public as $$ begin perform public.admin_guard(); return query select * from public.reports order by resolved asc,created_at desc; end $$;
create policy ann_admin_update on public.announcements for update to authenticated using(public.is_admin()) with check(public.is_admin());
create policy cfg_admin_update on public.app_config for update to authenticated using(public.is_admin()) with check(public.is_admin());
create or replace function public.update_my_nickname(p_nickname text) returns void language plpgsql security definer set search_path=public as $$ begin if auth.uid() is null or public.is_banned() then raise exception 'forbidden'; end if; update public.profiles set nickname=left(trim(coalesce(p_nickname,'')),40) where id=auth.uid(); end $$;




create or replace function public.reset_my_progress() returns void language plpgsql security definer set search_path=public as $$ begin if auth.uid() is null or public.is_banned() then raise exception 'forbidden'; end if; delete from public.attempts where owner_id=auth.uid(); end $$;
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path=public as $$ begin if auth.uid() is null then raise exception 'forbidden'; end if; delete from auth.users where id=auth.uid(); end $$;


-- Run this once in Supabase SQL Editor to enable private, link-based topic sharing.
create table if not exists public.topic_shares (
  token uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users on delete cascade,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

create table if not exists public.topic_share_imports (
  token uuid not null references public.topic_shares(token) on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  topic_id text not null references public.topics(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (token, user_id)
);

alter table public.topic_shares enable row level security;
alter table public.topic_share_imports enable row level security;

create or replace function public.create_topic_share(p_topic_id text)
returns uuid
language plpgsql security definer set search_path=public
as $$
declare
  uid uuid := auth.uid();
  payload jsonb;
  share_token uuid;
begin
  if uid is null or public.is_banned() then raise exception 'forbidden'; end if;

  select jsonb_build_object(
    'name', t.name,
    'chapters', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'ord', c.ord, 'question_count', c.question_count) order by c.ord)
      from public.chapters c where c.topic_id=t.id
    ), '[]'::jsonb),
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', q.id, 'chapter_id', q.chapter_id, 'source_id', q.source_id, 'ord', q.ord,
        'body', q.body, 'image', q.image, 'options', q.options,
        'is_multiple', q.is_multiple, 'is_difficult', q.is_difficult
      ) order by c.ord, q.ord)
      from public.questions q join public.chapters c on c.id=q.chapter_id
      where q.topic_id=t.id
    ), '[]'::jsonb)
  ) into payload
  from public.topics t where t.id=p_topic_id and t.owner_id=uid;

  if payload is null then raise exception 'topic_not_found'; end if;
  insert into public.topic_shares(owner_id,payload) values(uid,payload) returning token into share_token;
  return share_token;
end $$;

create or replace function public.get_topic_share_preview(p_token uuid)
returns jsonb
language plpgsql security definer stable set search_path=public
as $$
declare payload jsonb;
begin
  select s.payload into payload from public.topic_shares s where s.token=p_token;
  if payload is null then return null; end if;
  return jsonb_build_object(
    'name', payload->>'name',
    'chapter_count', jsonb_array_length(coalesce(payload->'chapters','[]'::jsonb)),
    'question_count', jsonb_array_length(coalesce(payload->'questions','[]'::jsonb))
  );
end $$;

create or replace function public.import_shared_topic(p_token uuid)
returns text
language plpgsql security definer set search_path=public
as $$
declare
  uid uuid := auth.uid();
  payload jsonb;
  chapter_rows jsonb := '[]'::jsonb;
  question_rows jsonb := '[]'::jsonb;
  chapter_map jsonb := '{}'::jsonb;
  chapter jsonb;
  question jsonb;
  new_chapter_id text;
  new_topic_id text := gen_random_uuid()::text;
  existing_topic_id text;
begin
  if uid is null or public.is_banned() then raise exception 'forbidden'; end if;
  select i.topic_id into existing_topic_id from public.topic_share_imports i where i.token=p_token and i.user_id=uid;
  if existing_topic_id is not null then return existing_topic_id; end if;

  select s.payload into payload from public.topic_shares s where s.token=p_token;
  if payload is null then raise exception 'share_not_found'; end if;

  for chapter in select value from jsonb_array_elements(coalesce(payload->'chapters','[]'::jsonb)) loop
    new_chapter_id := gen_random_uuid()::text;
    chapter_map := chapter_map || jsonb_build_object(chapter->>'id',new_chapter_id);
    chapter_rows := chapter_rows || jsonb_build_array(jsonb_build_object(
      'id',new_chapter_id, 'name',chapter->>'name', 'ord',coalesce((chapter->>'ord')::int,0),
      'question_count',coalesce((chapter->>'question_count')::int,0)
    ));
  end loop;

  for question in select value from jsonb_array_elements(coalesce(payload->'questions','[]'::jsonb)) loop
    new_chapter_id := chapter_map->>(question->>'chapter_id');
    if new_chapter_id is not null then
      question_rows := question_rows || jsonb_build_array(jsonb_build_object(
        'id',new_topic_id||':q:'||gen_random_uuid()::text, 'chapter_id',new_chapter_id,
        'source_id',coalesce(question->>'source_id',question->>'id'), 'ord',coalesce((question->>'ord')::int,0),
        'body',question->>'body', 'image',question->'image', 'options',question->'options',
        'is_multiple',coalesce((question->>'is_multiple')::boolean,false),
        'is_difficult',coalesce((question->>'is_difficult')::boolean,false)
      ));
    end if;
  end loop;

  perform public.import_topic(
    jsonb_build_object('id',new_topic_id,'name',payload->>'name','created_at',floor(extract(epoch from clock_timestamp())*1000)::bigint),
    chapter_rows, question_rows, null
  );
  insert into public.topic_share_imports(token,user_id,topic_id) values(p_token,uid,new_topic_id);
  return new_topic_id;
end $$;

revoke all on public.topic_shares, public.topic_share_imports from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant execute on function public.create_topic_share(text) to authenticated;
grant execute on function public.get_topic_share_preview(uuid) to anon, authenticated;
grant execute on function public.import_shared_topic(uuid) to authenticated;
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
