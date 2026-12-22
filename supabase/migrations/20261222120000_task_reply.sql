-- 1차 촉구를 받은 직원이 사용 계획서를 냈는지. '사용 계획서 확인'(source_key가 r로 끝나는 단계)에만 쓴다.
alter table public.tasks add column reply text check (reply in ('full', 'partial', 'none'));
alter table public.tasks add constraint tasks_reply_done_check check (reply is null or (status = 'done' and source_key is not null));
