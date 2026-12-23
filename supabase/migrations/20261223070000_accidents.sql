-- 산업재해 기록. 다친 내용은 민감 정보라 관리자 중에서도 'accident'를 지정받은 사람만 본다.
-- 근거(2026-12-23 확인): 산업안전보건법 시행규칙 제72조(인적사항, 일시·장소, 원인·과정, 재발방지 계획 기록), 제73조(3일 이상 휴업이 필요하면 1개월 안에 조사표 제출),
--   제27조 제1항(전년도에 산재가 없어야 정기교육 감면)
create table public.accidents (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  employee_id uuid references public.employees (id),
  -- 명단에서 지워도 남도록 이름을 함께 둔다.
  victim text not null check (char_length(victim) between 1 and 50),
  occurred_on date not null check (occurred_on >= '2015-01-01'),
  occurred_time time,
  place text not null default '' check (char_length(place) <= 100),
  injury text not null default '' check (char_length(injury) <= 200),
  description text not null check (char_length(description) between 1 and 2000),
  cause text not null default '' check (char_length(cause) <= 2000),
  prevention text not null default '' check (char_length(prevention) <= 2000),
  -- 실제로 쉰 날이 아니라 의사 소견으로 필요한 휴업이다.
  absence text not null default '확인 중' check (absence in ('확인 중', '3일 이상', '3일 미만')),
  rest_days int check (rest_days between 0 and 3000),
  claim text not null default '신청 전' check (claim in ('신청 전', '심사 중', '승인', '불승인', '신청 안 함')),
  applied_on date,
  decided_on date,
  reported_on date,
  evidence text not null default '' check (char_length(evidence) <= 200),
  note text not null default '' check (char_length(note) <= 1000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint accidents_dates_check check (applied_on >= occurred_on and decided_on >= coalesce(applied_on, occurred_on) and reported_on >= occurred_on)
);
create index accidents_occurred_idx on public.accidents (occurred_on desc) where deleted_at is null;
create index accidents_employee_idx on public.accidents (employee_id);
create trigger accidents_updated_at before update on public.accidents for each row execute function public.set_updated_at();
create trigger accidents_audit after insert or update or delete on public.accidents for each row execute function public.write_audit_log();
alter table public.accidents enable row level security;
revoke all on public.accidents from anon, authenticated;
grant select, insert on public.accidents to authenticated;
grant update (site_id, employee_id, victim, occurred_on, occurred_time, place, injury, description, cause, prevention, absence, rest_days, claim, applied_on, decided_on, reported_on, evidence, note, deleted_at)
  on public.accidents to authenticated;
create policy accidents_select on public.accidents for select to authenticated
  using ((select public.has_role('admin')) and (select public.has_grant('accident')));
create policy accidents_insert on public.accidents for insert to authenticated
  with check ((select public.has_role('admin')) and (select public.has_grant('accident')) and created_by = (select auth.uid()));
create policy accidents_update on public.accidents for update to authenticated
  using ((select public.has_role('admin')) and (select public.has_grant('accident')))
  with check ((select public.has_role('admin')) and (select public.has_grant('accident')));

drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.has_role('admin'))
    and (table_name not in ('employee_payroll', 'employee_pay') or (select public.has_grant('payroll')))
    and (table_name <> 'accidents' or (select public.has_grant('accident'))));

-- 교육 대상·기준에는 해마다 몇 건인지만 알려준다. 불승인된 것은 산재로 세지 않는다.
create function public.accident_years()
returns table (year int, count int) language sql stable security definer set search_path = ''
as $$
  select extract(year from occurred_on)::int, count(*)::int from public.accidents
  where deleted_at is null and claim <> '불승인' and public.has_role('admin') group by 1;
$$;
revoke all on function public.accident_years() from public, anon;
grant execute on function public.accident_years() to authenticated;

-- 산재를 적으면 다음 해의 교육시간 감면을 끈다.
create function public.stop_training_cut()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.deleted_at is null and new.claim <> '불승인' then
    update public.training_years set no_accident = false where no_accident and year = extract(year from new.occurred_on)::int + 1;
  end if;
  return null;
end;
$$;
revoke all on function public.stop_training_cut() from public, anon, authenticated;
create trigger accidents_stop_training_cut after insert or update on public.accidents for each row execute function public.stop_training_cut();

-- 전년도 산재 기록이 있으면 감면을 켤 수 없다.
create function public.check_training_cut()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if new.no_accident and exists (
    select 1 from public.accidents where deleted_at is null and claim <> '불승인' and extract(year from occurred_on)::int = new.year - 1
  ) then
    raise exception 'accident_recorded' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function public.check_training_cut() from public, anon, authenticated;
create trigger training_years_check_cut before insert or update on public.training_years for each row execute function public.check_training_cut();
