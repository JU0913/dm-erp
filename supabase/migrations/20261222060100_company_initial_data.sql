-- 회사 초기 데이터. docs/PLAN.md §1의 값만 넣고, 모르는 값은 비워 둔다.
-- 시행일 2011-01-01은 개업 연도(2011년)의 첫날로 둔 기준값이며 실제 개업일이 아니다.
insert into public.company_profiles
  (effective_from, legal_name, english_name, corp_type, biz_type, biz_item, capital, founded_year)
values
  ('2011-01-01', '주식회사 디엠공업사', 'DM AUTO INDUSTRY', '주식회사', '서비스업 등', '자동차정비업 등', 50000000, 2011);

insert into public.brand_assets (effective_from, primary_color) values ('2011-01-01', '#f97316');

insert into public.sites (name, kind, address, status, note, sort) values
  ('서초정비사업소', '사업소', '서울특별시 서초구 양재동', '운영', '2026년 6월 개설 (일자 확인 필요)', 1),
  ('성수 사업장', null, '서울특별시 성동구 성수동', '이전', '2026년 6월 이전 (일자 확인 필요)', 2),
  ('방배 신축장', null, '서울특별시 서초구 방배동 남태령 인근', '예정', '', 3);
