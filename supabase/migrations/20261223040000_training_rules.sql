-- 정기 안전보건교육의 무재해 감면과 온라인 인정 한도.
-- 근거(2026-12-23 확인): 산업안전보건법 시행규칙 제27조 제1항(전년도 무재해면 다음 해 정기교육을 50% 범위에서 면제),
--   안전보건교육규정 제3조의2 제2항 제3호(관리감독자 정기교육은 1/2 이상, 특별교육은 2/3 이상을 집체·현장·비대면 실시간으로)
create table public.training_years (
  id uuid primary key default gen_random_uuid(),
  year int not null unique check (year between 2026 and 2100),
  -- 전년도에 산업재해가 없었고 안전보건공단 산업재해율 확인서를 받아 두었는지.
  no_accident boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger training_years_updated_at before update on public.training_years for each row execute function public.set_updated_at();
create trigger training_years_audit after insert or update or delete on public.training_years for each row execute function public.write_audit_log();
alter table public.training_years enable row level security;
revoke all on public.training_years from anon, authenticated;
grant select, insert on public.training_years to authenticated;
grant update (no_accident) on public.training_years to authenticated;
create policy training_years_select on public.training_years for select to authenticated using ((select public.has_role('admin')));
create policy training_years_insert on public.training_years for insert to authenticated
  with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy training_years_update on public.training_years for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

-- 녹화 강의로 채울 수 있는 비율(%).
alter table public.training_courses add column online_percent int not null default 100 check (online_percent between 0 and 100);
update public.training_courses set online_percent = 50 where code = 'supervisor';
update public.training_courses set online_percent = 33 where code = 'special';
update public.training_courses set guide = '해마다 16시간입니다. 전년도에 산재가 없었으면 8시간까지 줄일 수 있습니다. 녹화된 온라인 강의는 절반까지만 인정됩니다.' where code = 'supervisor';

alter table public.training_sessions drop constraint training_sessions_method_check;
alter table public.training_sessions add constraint training_sessions_method_check check (method in ('집합교육', '실시간 화상', '온라인', '외부 위탁', '자료 배포'));
alter table public.training_plans drop constraint training_plans_method_check;
alter table public.training_plans add constraint training_plans_method_check check (method in ('집합교육', '실시간 화상', '온라인', '외부 위탁', '자료 배포'));
