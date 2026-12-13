-- Keep one answer_log row per question in an attempt when a user revisits and changes an answer.
create or replace function public.save_answer(
  p_attempt text,
  p_question text,
  p_selected jsonb,
  p_correct boolean,
  p_answered_at bigint
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  a public.attempts;
  next_answers jsonb;
begin
  select * into a
  from public.attempts
  where id = p_attempt and owner_id = auth.uid()
  for update;

  if not found or a.status <> 'in_progress' or public.is_banned() then
    raise exception 'forbidden';
  end if;

  next_answers := jsonb_set(
    a.answers,
    array[p_question],
    jsonb_build_object('selected', p_selected, 'correct', p_correct)
  );

  update public.attempts
  set answers = next_answers,
      total = (select count(*) from jsonb_object_keys(next_answers)),
      correct = (select count(*) from jsonb_each(next_answers) where value->>'correct' = 'true')
  where id = p_attempt;

  delete from public.answer_log
  where owner_id = auth.uid()
    and attempt_id = p_attempt
    and question_id = p_question;

  insert into public.answer_log(owner_id, attempt_id, topic_id, chapter_id, question_id, mode, selected, is_correct, answered_at)
  values(auth.uid(), p_attempt, a.topic_id, a.chapter_id, p_question, a.mode, p_selected, p_correct, p_answered_at);
end;
$$;
