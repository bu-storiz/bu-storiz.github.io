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
