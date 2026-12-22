-- 7단계: 할 일. 직접 적은 일과, 입사일로 계산한 연차 촉구 기한의 처리 결과를 저장한다.
-- 계산한 기한은 저장하지 않고 화면에서 만든다. 처리하면 source_key와 함께 그때의 제목과 기한을 남긴다.
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  source_key text check (char_length(source_key) <= 100),
  employee_id uuid references public.employees (id),
  title text not null check (char_length(title) between 1 and 200),
  start_on date,
  due_on date not null,
  status text not null default 'open' check (status in ('open', 'done', 'skipped')),
  done_on date,
  note text not null default '' check (char_length(note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint tasks_done_check check ((status = 'open') = (done_on is null)),
  constraint tasks_source_check check (source_key is null or status <> 'open')
);
create unique index tasks_source_key on public.tasks (source_key) where deleted_at is null;

create trigger tasks_updated_at before update on public.tasks for each row execute function public.set_updated_at();
create trigger tasks_audit after insert or update or delete on public.tasks for each row execute function public.write_audit_log();
alter table public.tasks enable row level security;
revoke all on public.tasks from anon, authenticated;
grant select, insert on public.tasks to authenticated;
grant update (title, due_on, status, done_on, note, deleted_at) on public.tasks to authenticated;
create policy tasks_select on public.tasks for select to authenticated using ((select public.has_role('admin')));
create policy tasks_insert on public.tasks for insert to authenticated
  with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy tasks_update on public.tasks for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

-- 올해 남은 촉구 기한을 평일로 옮기는 데 필요하다.
insert into public.holidays (day, name) select '2026-12-25', '성탄절'
where not exists (select 1 from public.holidays where day = '2026-12-25' and deleted_at is null);
