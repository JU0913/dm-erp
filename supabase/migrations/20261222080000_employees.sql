-- 1주차 5단계: 직원 명단, 급여·계좌·퇴직금 정산, 직원을 고르면 채워지는 증명서
-- RLS는 행 단위라, 볼 수 있는 사람이 다른 정보는 표를 나눈다.
--   employees          관리자 전체, 직원은 연결된 본인 행
--   employee_private   관리자
--   employee_payroll, employee_pay   민감 영역 'payroll'을 지정받은 관리자만. 역할이 내려가면 지정이 남아 있어도 막힌다
-- 주민등록번호 컬럼은 만들지 않는다.

create table public.employees (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  user_id uuid references public.profiles (id),
  name text not null check (char_length(name) between 1 and 50),
  department text not null default '' check (char_length(department) <= 50),
  position text not null default '' check (char_length(position) <= 50),
  duty text not null default '' check (char_length(duty) <= 100),
  hired_on date not null,
  left_on date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint employees_dates_check check (left_on >= hired_on)
);
create unique index employees_user_key on public.employees (user_id) where deleted_at is null;
create unique index employees_name_hired_key on public.employees (name, hired_on) where deleted_at is null;

create table public.employee_private (
  id uuid primary key references public.employees (id),
  birth date,
  address text not null default '' check (char_length(address) <= 200),
  phone text not null default '' check (char_length(phone) <= 30),
  note text not null default '' check (char_length(note) <= 1000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.employee_payroll (
  id uuid primary key references public.employees (id),
  bank_name text not null default '' check (char_length(bank_name) <= 50),
  account_no text not null default '' check (account_no ~ '^([0-9-]{6,30})?$'),
  account_holder text not null default '' check (char_length(account_holder) <= 50),
  severance_status text not null default '해당 없음' check (severance_status in ('해당 없음', '정산 전', '정산 완료')),
  severance_settled_on date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint employee_payroll_severance_check check ((severance_status = '정산 완료') = (severance_settled_on is not null))
);

-- 급여는 덮어쓰지 않고 적용일별로 쌓는다.
create table public.employee_pay (
  id uuid primary key default gen_random_uuid(),
  employee_id uuid not null references public.employees (id),
  effective_from date not null,
  base_pay bigint not null check (base_pay >= 0),
  fixed_overtime_pay bigint not null default 0 check (fixed_overtime_pay >= 0),
  other_allowance bigint not null default 0 check (other_allowance >= 0),
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index employee_pay_effective_key on public.employee_pay (employee_id, effective_from) where deleted_at is null;

do $$
declare t text;
begin
  foreach t in array array['employees', 'employee_private', 'employee_payroll', 'employee_pay'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t || '_audit', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
  end loop;
  foreach t in array array['employees', 'employee_private'] loop
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_role(''admin'')) and created_by = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_role(''admin''))) with check ((select public.has_role(''admin'')))', t || '_update', t);
  end loop;
  foreach t in array array['employee_payroll', 'employee_pay'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_role(''admin'')) and (select public.has_grant(''payroll'')))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_role(''admin'')) and (select public.has_grant(''payroll'')) and created_by = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_role(''admin'')) and (select public.has_grant(''payroll''))) with check ((select public.has_role(''admin'')) and (select public.has_grant(''payroll'')))', t || '_update', t);
  end loop;
end;
$$;

create policy employees_select on public.employees for select to authenticated
  using ((select public.has_role('admin')) or (user_id = (select auth.uid()) and (select public.has_role('manager', 'staff'))));
create policy employee_private_select on public.employee_private for select to authenticated
  using ((select public.has_role('admin')));

grant update (site_id, user_id, name, department, position, duty, hired_on, left_on, deleted_at) on public.employees to authenticated;
grant update (birth, address, phone, note) on public.employee_private to authenticated;
grant update (bank_name, account_no, account_holder, severance_status, severance_settled_on) on public.employee_payroll to authenticated;
grant update (deleted_at) on public.employee_pay to authenticated;

-- 변경 기록에는 바뀐 금액과 계좌가 그대로 남으므로, 급여 표의 기록도 지정받은 사람만 본다.
drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.has_role('admin'))
    and (table_name not in ('employee_payroll', 'employee_pay') or (select public.has_grant('payroll'))));

-- 직원 기본정보와 개인정보를 한 번에 저장한다. 엑셀로 여러 명을 넣을 때 한 명이라도 실패하면 모두 취소된다.
-- security invoker이므로 RLS가 그대로 적용된다.
create function public.save_employees(rows jsonb)
returns setof uuid language plpgsql security invoker set search_path = ''
as $$
declare
  item jsonb;
  target uuid;
begin
  for item in select * from jsonb_array_elements(rows) loop
    target := (item ->> 'id')::uuid;
    if target is null then
      insert into public.employees (site_id, user_id, name, department, position, duty, hired_on, left_on)
      values ((item ->> 'site_id')::uuid, (item ->> 'user_id')::uuid, item ->> 'name', coalesce(item ->> 'department', ''),
        coalesce(item ->> 'position', ''), coalesce(item ->> 'duty', ''), (item ->> 'hired_on')::date, (item ->> 'left_on')::date)
      returning id into target;
      insert into public.employee_private (id, birth, address, phone, note)
      values (target, (item ->> 'birth')::date, coalesce(item ->> 'address', ''), coalesce(item ->> 'phone', ''), coalesce(item ->> 'note', ''));
    else
      update public.employees set
        site_id = (item ->> 'site_id')::uuid, user_id = (item ->> 'user_id')::uuid, name = item ->> 'name',
        department = coalesce(item ->> 'department', ''), position = coalesce(item ->> 'position', ''), duty = coalesce(item ->> 'duty', ''),
        hired_on = (item ->> 'hired_on')::date, left_on = (item ->> 'left_on')::date
      where id = target and deleted_at is null;
      if not found then
        raise exception 'employee_not_found' using errcode = 'P0001';
      end if;
      update public.employee_private set
        birth = (item ->> 'birth')::date, address = coalesce(item ->> 'address', ''), phone = coalesce(item ->> 'phone', ''), note = coalesce(item ->> 'note', '')
      where id = target;
    end if;
    return next target;
  end loop;
end;
$$;
revoke execute on function public.save_employees(jsonb) from public, anon;
grant execute on function public.save_employees(jsonb) to authenticated;

-- 급여의 같은 적용일은 이전 행을 취소하고 새 행으로 바꾼다.
create function public.supersede_same_pay()
returns trigger language plpgsql set search_path = ''
as $$
begin
  update public.employee_pay set deleted_at = now()
  where employee_id = new.employee_id and effective_from = new.effective_from and deleted_at is null;
  return new;
end;
$$;
revoke execute on function public.supersede_same_pay() from public, anon, authenticated;
create trigger employee_pay_supersede before insert on public.employee_pay
  for each row execute function public.supersede_same_pay();

-- ── 양식 새 판 ───────────────────────────────────────────────
-- type 'employee': 직원을 고르면 fill에 적은 항목을 채운다. pool은 고를 수 있는 범위(active=재직자, all=퇴직자 포함).
-- 재직·퇴직증명서는 생년월일과 주소가 필수다(2026-12-22 사용자 결정).
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select v.template_id, 2, v.title_field, v.required_company,
  (select jsonb_agg(
    case
      when f ->> 'key' = 'name' then f || jsonb_build_object('type', 'employee',
        'pool', case when t.key = 'employment_cert' then 'active' else 'all' end,
        'fill', jsonb_build_object('birth', 'birth', 'address', 'address', 'hired_on', 'hired_on', 'department', 'department', 'duty', 'duty')
          || case when t.key = 'retirement_cert' then jsonb_build_object('left_on', 'left_on') else '{}'::jsonb end)
      when f ->> 'key' in ('birth', 'address') then f || '{"required": true}'::jsonb
      when f ->> 'key' = 'agent_name' then f || jsonb_build_object('type', 'employee', 'pool', 'active',
        'fill', jsonb_build_object('agent_birth', 'birth', 'agent_address', 'address', 'agent_phone', 'phone', 'agent_relation', 'relation'))
      else f
    end order by n)
   from jsonb_array_elements(v.fields_schema) with ordinality as e(f, n)),
  v.body_html
from public.template_versions v join public.document_templates t on t.id = v.template_id
where t.key in ('employment_cert', 'retirement_cert', 'power_of_attorney') and v.version = 1;
