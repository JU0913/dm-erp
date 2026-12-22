-- 2026년 입사자가 2026년에 쓴 월차. 이 시스템에는 2026년 기록이 없어 직접 적는다. null은 '아직 확인 안 함'이다.
alter table public.leave_grants add column prior_used numeric(5, 2) check (prior_used between 0 and 11);
grant update (prior_used) on public.leave_grants to authenticated;
