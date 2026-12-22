-- 운영 초기 데이터: docs/PLAN.md §1 의 값만 넣는다.
-- 대표자, 사업자번호, 상세주소, 전화, 계좌, 부서, 결재권자는 빈칸(null). 지어내지 않는다.
-- 양식 10종은 seed.templates.sql (npm run templates:seed 로 생성)

insert into public.sites (id, name, kind, address, status, sort, note) values
  ('00000000-0000-4000-8000-000000000101', '성수 사업장', '사업소', '서울특별시 성동구 성수동', '이전', 3,
   '2026년 6월 양재동으로 이전. 상세주소·폐쇄일 확인 필요'),
  ('00000000-0000-4000-8000-000000000102', '서초정비사업소', '사업소', '서울특별시 서초구 양재동', '운영', 1,
   '2026년 6월 이전. 상세주소·전화·개설일 확인 필요'),
  ('00000000-0000-4000-8000-000000000103', '방배 신축장', '신축 예정', '서울특별시 서초구 방배동 남태령 인근', '예정', 2,
   '개설 시 상태를 운영으로 변경')
on conflict (id) do nothing;

-- 최초 회사정보. effective_from 은 개업 연도 기준 임시값(정확한 개업일 확인 필요).
-- 상호 변경(디엠오토컴플렉스)은 시행일이 정해지면 화면에서 새 행으로 추가한다.
insert into public.company_profiles
  (id, legal_name, trade_name, english_name, corp_type, biz_type, biz_item, capital, effective_from, note)
values
  ('00000000-0000-4000-8000-000000000201', '주식회사 디엠공업사', '서초정비사업소', 'DM AUTO INDUSTRY', '주식회사',
   '서비스업 등', '자동차정비업 등', 50000000, '2011-01-01',
   '영문명은 가칭. 업태·종목은 사업자등록증 기준 확인 필요. 대표자·사업자번호·본점주소·전화 확인 필요')
on conflict (id) do nothing;

insert into public.brand_assets (id, primary_color, effective_from, note) values
  ('00000000-0000-4000-8000-000000000301', '#F97316', '2011-01-01', '로고 변경 예정. 확정되면 새 행으로 등록')
on conflict (id) do nothing;
