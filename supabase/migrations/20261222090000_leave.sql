-- 6단계: 연차 관리. 근거: 회사의 2027 연차관리대장(조기퇴근 배정 규칙, 표시 기호)
-- 관리자가 기록하고, 직원은 로그인 계정이 연결된 본인 기록만 본다. 출근은 기본값이라 저장하지 않는다.

-- 연차 대상 여부. null이면 직위가 '대표'로 시작하는 사람을 대상에서 뺀다(법정 연차는 근로자에게만 생긴다).
alter table public.employees add column leave_exempt boolean;
grant update (leave_exempt) on public.employees to authenticated;

create table public.holidays (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  name text not null check (char_length(name) between 1 and 50),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index holidays_day_key on public.holidays (day) where deleted_at is null;

-- 연도별 기준. 행이 없으면 조기퇴근은 연차에서 빼지 않는다(0일).
create table public.leave_rules (
  id uuid primary key default gen_random_uuid(),
  year int not null check (year between 2027 and 2100),
  early_leave_days numeric(4, 3) not null default 0 check (early_leave_days in (0, 0.25)),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index leave_rules_year_key on public.leave_rules (year) where deleted_at is null;

create table public.leave_grants (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  year int not null check (year between 2027 and 2100),
  regular numeric(5, 2) not null default 0 check (regular between 0 and 99),
  monthly numeric(5, 2) not null default 0 check (monthly between 0 and 11),
  carried numeric(5, 2) not null default 0 check (carried between 0 and 99),
  adjustment numeric(5, 2) not null default 0 check (adjustment between -99 and 99),
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index leave_grants_employee_year_key on public.leave_grants (employee_id, year) where deleted_at is null;

create table public.leave_entries (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  work_date date not null check (work_date >= '2027-01-01'),
  code text not null check (code in ('조', '연', '반', '공', '결')),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index leave_entries_employee_day_key on public.leave_entries (employee_id, work_date) where deleted_at is null;
create index leave_entries_day_idx on public.leave_entries (work_date) where deleted_at is null;

do $$
declare t text;
begin
  foreach t in array array['holidays', 'leave_rules', 'leave_grants', 'leave_entries'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_role(''admin'')) and created_by = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_role(''admin''))) with check ((select public.has_role(''admin'')))', t || '_update', t);
  end loop;
  foreach t in array array['holidays', 'leave_rules', 'leave_grants'] loop
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t || '_audit', t);
  end loop;
  foreach t in array array['holidays', 'leave_rules'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.current_user_role()) is not null)', t || '_select', t);
  end loop;
  foreach t in array array['leave_grants', 'leave_entries'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_role(''admin'')) or ((select public.has_role(''manager'', ''staff'')) and employee_id in (select e.id from public.employees e where e.user_id = (select auth.uid()) and e.deleted_at is null)))', t || '_select', t);
  end loop;
end;
$$;
grant update (deleted_at) on public.holidays to authenticated;
grant update (early_leave_days) on public.leave_rules to authenticated;
grant update (regular, monthly, carried, adjustment, note) on public.leave_grants to authenticated;
grant update (code, deleted_at) on public.leave_entries to authenticated;

-- 한 번에 수백 건을 배정하므로, 변경 기록은 저장 한 번에 한 줄로 남기고 그 안에 바뀐 내용을 모두 담는다.
create function public.write_leave_audit()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare changes jsonb;
begin
  if tg_op = 'INSERT' then
    select jsonb_agg(jsonb_build_object('id', n.id, 'employee_id', n.employee_id, 'name', e.name, 'work_date', n.work_date, 'from', null, 'to', n.code) order by n.work_date, e.name)
    into changes from new_rows n join public.employees e on e.id = n.employee_id;
  elsif tg_op = 'UPDATE' then
    select jsonb_agg(jsonb_build_object('id', n.id, 'employee_id', n.employee_id, 'name', e.name, 'work_date', n.work_date,
      'from', case when o.deleted_at is null then o.code end, 'to', case when n.deleted_at is null then n.code end) order by n.work_date, e.name)
    into changes from new_rows n join old_rows o on o.id = n.id join public.employees e on e.id = n.employee_id;
  else
    select jsonb_agg(jsonb_build_object('id', o.id, 'employee_id', o.employee_id, 'name', e.name, 'work_date', o.work_date, 'from', o.code, 'to', null) order by o.work_date, e.name)
    into changes from old_rows o join public.employees e on e.id = o.employee_id;
  end if;
  if changes is not null then
    insert into public.audit_logs (actor_id, actor_email, table_name, row_id, action, before, after)
    values (auth.uid(), (select email from public.profiles where id = auth.uid()), tg_table_name, changes -> 0 ->> 'id', lower(tg_op), null, jsonb_build_object('changes', changes));
  end if;
  return null;
end;
$$;
revoke execute on function public.write_leave_audit() from public, anon, authenticated;
create trigger leave_entries_audit_insert after insert on public.leave_entries
  referencing new table as new_rows for each statement execute function public.write_leave_audit();
create trigger leave_entries_audit_update after update on public.leave_entries
  referencing old table as old_rows new table as new_rows for each statement execute function public.write_leave_audit();
create trigger leave_entries_audit_delete after delete on public.leave_entries
  referencing old table as old_rows for each statement execute function public.write_leave_audit();

-- 기록을 한 번에 저장한다. code가 null이면 출근(기록 지움). overwrite가 false면 이미 적힌 날은 건드리지 않는다.
create function public.save_leave_entries(rows jsonb, overwrite boolean)
returns int language plpgsql security invoker set search_path = ''
as $$
declare
  cleared int;
  saved int;
begin
  update public.leave_entries e set deleted_at = now()
  from jsonb_to_recordset(rows) as r(employee_id uuid, work_date date, code text)
  where r.code is null and overwrite and e.employee_id = r.employee_id and e.work_date = r.work_date and e.deleted_at is null;
  get diagnostics cleared = row_count;
  insert into public.leave_entries as e (employee_id, work_date, code)
  select r.employee_id, r.work_date, r.code
  from jsonb_to_recordset(rows) as r(employee_id uuid, work_date date, code text) where r.code is not null
  on conflict (employee_id, work_date) where deleted_at is null
  do update set code = excluded.code where overwrite and e.code <> excluded.code;
  get diagnostics saved = row_count;
  return cleared + saved;
end;
$$;
revoke execute on function public.save_leave_entries(jsonb, boolean) from public, anon;
grant execute on function public.save_leave_entries(jsonb, boolean) to authenticated;

-- 2027년 공휴일. 회사 연차관리대장(한국천문연구원 월력요항 기준)에서 옮겼다. 임시공휴일은 화면에서 추가한다.
insert into public.holidays (day, name) values
  ('2027-01-01', '신정'), ('2027-02-06', '설날 연휴'), ('2027-02-07', '설날'), ('2027-02-08', '설날 연휴'), ('2027-02-09', '설날 대체공휴일'),
  ('2027-03-01', '삼일절'), ('2027-05-01', '노동절'), ('2027-05-03', '노동절 대체공휴일'), ('2027-05-05', '어린이날'), ('2027-05-13', '부처님오신날'),
  ('2027-06-06', '현충일'), ('2027-07-17', '제헌절'), ('2027-07-19', '제헌절 대체공휴일'), ('2027-08-15', '광복절'), ('2027-08-16', '광복절 대체공휴일'),
  ('2027-09-14', '추석 연휴'), ('2027-09-15', '추석'), ('2027-09-16', '추석 연휴'), ('2027-10-03', '개천절'), ('2027-10-04', '개천절 대체공휴일'),
  ('2027-10-09', '한글날'), ('2027-10-11', '한글날 대체공휴일'), ('2027-12-25', '성탄절'), ('2027-12-27', '성탄절 대체공휴일');
