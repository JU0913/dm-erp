-- 1) 근태를 연차와 같은 표에 적는다. 휴일근무(휴)만 주말·공휴일에 적는다.
alter table public.leave_entries drop constraint leave_entries_code_check;
alter table public.leave_entries add constraint leave_entries_code_check check (code in ('조', '연', '반', '공', '결', '지', '퇴', '외', '휴'));

-- 2) 할 일과 일정을 한 표에 둔다. 일정은 처리하지 않고 날이 지나면 끝난다.
alter table public.tasks
  add column kind text not null default 'task' check (kind in ('task', 'event')),
  add column at_time time,
  add constraint tasks_event_check check (kind = 'task' or (status = 'open' and source_key is null and start_on is not null));
grant update (at_time) on public.tasks to authenticated;

-- 3) 근로계약서와 사직서. 파일에는 주민등록번호가 있을 수 있어 올리지 않고, 날짜와 보관 위치만 적는다.
create table public.employee_papers (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  employee_id uuid not null references public.employees (id),
  kind text not null check (kind in ('contract', 'resign')),
  contract_type text check (contract_type in ('정규직(기간 없음)', '계약직(기간 있음)', '단시간(아르바이트)')),
  reason text check (reason in ('본인 사정', '계약 만료', '권고사직', '정년', '해고', '기타')),
  signed_on date,
  start_on date,
  end_on date,
  delivered_on date,
  place text not null default '' check (char_length(place) <= 200),
  note text not null default '' check (char_length(note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint employee_papers_shape_check check (
    (kind = 'contract' and contract_type is not null and start_on is not null and reason is null and (contract_type <> '계약직(기간 있음)' or end_on is not null))
    or (kind = 'resign' and reason is not null and end_on is not null and contract_type is null and start_on is null and delivered_on is null)),
  constraint employee_papers_dates_check check (end_on >= start_on)
);
create index employee_papers_employee_idx on public.employee_papers (employee_id) where deleted_at is null;
create trigger employee_papers_updated_at before update on public.employee_papers for each row execute function public.set_updated_at();
create trigger employee_papers_audit after insert or update or delete on public.employee_papers for each row execute function public.write_audit_log();
alter table public.employee_papers enable row level security;
revoke all on public.employee_papers from anon, authenticated;
grant select, insert on public.employee_papers to authenticated;
grant update (contract_type, reason, signed_on, start_on, end_on, delivered_on, place, note, deleted_at) on public.employee_papers to authenticated;
create policy employee_papers_select on public.employee_papers for select to authenticated
  using ((select public.has_role('admin')) and (select public.has_grant('labor_contract')));
create policy employee_papers_insert on public.employee_papers for insert to authenticated
  with check ((select public.has_role('admin')) and (select public.has_grant('labor_contract')) and created_by = (select auth.uid()));
create policy employee_papers_update on public.employee_papers for update to authenticated
  using ((select public.has_role('admin')) and (select public.has_grant('labor_contract')))
  with check ((select public.has_role('admin')) and (select public.has_grant('labor_contract')));

drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.has_role('admin'))
    and (table_name not in ('employee_payroll', 'employee_pay') or (select public.has_grant('payroll')))
    and (table_name <> 'employee_papers' or (select public.has_grant('labor_contract')))
    and (table_name <> 'accidents' or (select public.has_grant('accident'))));

-- 4) 새 직원의 기본정보, 근로계약서, 급여, 계좌를 한 번에 저장한다. 하나라도 실패하면 모두 취소된다. RLS가 그대로 적용된다.
create function public.register_employee(item jsonb, contract jsonb, pay jsonb, account jsonb)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare
  target uuid;
  hired date := (item ->> 'hired_on')::date;
begin
  select public.save_employees(jsonb_build_array(item)) into target;
  if contract is not null then
    insert into public.employee_papers (employee_id, kind, contract_type, start_on, end_on, signed_on, delivered_on, place)
    values (target, 'contract', contract ->> 'contract_type', hired, (contract ->> 'end_on')::date, (contract ->> 'signed_on')::date, (contract ->> 'delivered_on')::date, coalesce(contract ->> 'place', ''));
  end if;
  if pay is not null then
    insert into public.employee_pay (employee_id, effective_from, base_pay, fixed_overtime_pay, other_allowance, note)
    values (target, hired, (pay ->> 'base_pay')::bigint, coalesce((pay ->> 'fixed_overtime_pay')::bigint, 0), coalesce((pay ->> 'other_allowance')::bigint, 0), coalesce(pay ->> 'note', ''));
  end if;
  if account is not null then
    insert into public.employee_payroll (id, bank_name, account_no, account_holder, severance_status)
    values (target, coalesce(account ->> 'bank_name', ''), coalesce(account ->> 'account_no', ''), coalesce(account ->> 'account_holder', ''), '정산 전');
  end if;
  return target;
end;
$$;
revoke execute on function public.register_employee(jsonb, jsonb, jsonb, jsonb) from public, anon;
grant execute on function public.register_employee(jsonb, jsonb, jsonb, jsonb) to authenticated;
