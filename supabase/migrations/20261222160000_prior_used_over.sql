-- 2026년에 생긴 월차보다 더 쉬게 한 직원도 쓴 일수를 그대로 적을 수 있게 한다. 넘는 일수는 추가 휴무이고 2027년 연차에서 빼지 않는다.
alter table public.leave_grants drop constraint leave_grants_prior_used_check;
alter table public.leave_grants add constraint leave_grants_prior_used_check check (prior_used between 0 and 99);
