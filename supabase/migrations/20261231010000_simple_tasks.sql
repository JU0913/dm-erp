-- 홈에서 날짜와 내용만 적고 체크로 끝내는 간단 할 일.
alter table public.tasks add column simple boolean not null default false;

-- 매주·매달 되풀이되는 간단 할 일. 회차는 저장하지 않고 시작일에서 계산하고, 체크하면 tasks에 한 줄 남는다.
create table public.task_repeats (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  title text not null check (char_length(title) between 1 and 200),
  every text not null check (every in ('week', 'month')),
  start_on date not null,
  -- 이날부터는 나오지 않는다. 지난 완료 기록은 남는다.
  ended_on date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create trigger task_repeats_updated_at before update on public.task_repeats for each row execute function public.set_updated_at();
create trigger task_repeats_audit after insert or update or delete on public.task_repeats for each row execute function public.write_audit_log();
alter table public.task_repeats enable row level security;
revoke all on public.task_repeats from anon, authenticated;
grant select, insert on public.task_repeats to authenticated;
grant update (title, ended_on, deleted_at) on public.task_repeats to authenticated;
create policy task_repeats_select on public.task_repeats for select to authenticated using ((select public.has_role('admin')));
create policy task_repeats_insert on public.task_repeats for insert to authenticated with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy task_repeats_update on public.task_repeats for update to authenticated using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));
