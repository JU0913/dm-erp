-- 재직 중에 한 퇴직금 중간정산. 퇴직할 때의 정산(severance_status)과 따로 적는다.
alter table public.employee_payroll
  add column interim_settled_on date,
  add column interim_note text not null default '' check (char_length(interim_note) <= 200);
grant update (interim_settled_on, interim_note) on public.employee_payroll to authenticated;
