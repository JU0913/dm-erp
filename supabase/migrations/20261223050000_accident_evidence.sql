-- 안전보건공단이 2026-12-18에 산업재해율 조회결과(확인서) 발급을 끝내고 12-21부터 '사업장 산업재해 현황 조회'로 바꿨다.
-- 발급 양식이 없으므로 언제 조회했고 증빙을 어디에 두었는지 적는다. no_accident는 조회 결과를 보관했을 때만 켠다.
alter table public.training_years
  add column checked_on date,
  add column evidence text not null default '' check (char_length(evidence) <= 200);
grant update (checked_on, evidence) on public.training_years to authenticated;
