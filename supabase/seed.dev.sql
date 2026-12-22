-- 개발·테스트 전용 가상 데이터. 운영 DB 에 넣지 않는다.
-- 이름·번호·계좌는 모두 가상이며 '(가상)' 표시를 붙인다.
-- 로그인: admin@dm-erp.test / manager@dm-erp.test / staff@dm-erp.test, 비밀번호 devpass1234

-- 부서
insert into public.departments (id, name, sort) values
  ('00000000-0000-4000-8000-000000000401', '관리팀(가상)', 1),
  ('00000000-0000-4000-8000-000000000402', '정비팀(가상)', 2),
  ('00000000-0000-4000-8000-000000000403', '판금도장팀(가상)', 3)
on conflict (id) do nothing;

-- 직원
insert into public.employees (id, site_id, name, department_id, position, job_title, employment_type, hired_on, left_on, phone) values
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000102', '김가상', '00000000-0000-4000-8000-000000000401', '대표이사', '대표', '정규직', '2011-03-02', null, '010-0000-0001'),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000102', '이테스트', '00000000-0000-4000-8000-000000000402', '팀장', '정비책임자', '정규직', '2015-07-01', null, '010-0000-0002'),
  ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000102', '박예시', '00000000-0000-4000-8000-000000000402', '사원', null, '정규직', '2023-02-13', null, '010-0000-0003'),
  ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000102', '최샘플', '00000000-0000-4000-8000-000000000403', '대리', null, '정규직', '2019-09-16', null, '010-0000-0004'),
  ('00000000-0000-4000-8000-000000000505', '00000000-0000-4000-8000-000000000101', '정더미', '00000000-0000-4000-8000-000000000403', '주임', null, '계약직', '2020-01-06', '2025-12-31', '010-0000-0005')
on conflict (id) do nothing;

-- 로그인 계정 (Supabase Auth)
do $$
declare
  v record;
begin
  for v in select * from (values
    ('00000000-0000-4000-8000-000000000601'::uuid, 'admin@dm-erp.test'),
    ('00000000-0000-4000-8000-000000000602'::uuid, 'manager@dm-erp.test'),
    ('00000000-0000-4000-8000-000000000603'::uuid, 'staff@dm-erp.test')
  ) as t(id, email) loop
    if not exists (select 1 from auth.users where id = v.id) then
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                              confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', v.id, 'authenticated', 'authenticated', v.email,
              extensions.crypt('devpass1234', extensions.gen_salt('bf')), now(),
              '{"provider":"email","providers":["email"]}', '{}', now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), v.id, v.id::text,
              jsonb_build_object('sub', v.id::text, 'email', v.email, 'email_verified', true),
              'email', now(), now(), now());
    end if;
  end loop;
end $$;

-- 앱 사용자 (같은 이메일의 auth 계정과 자동 연결)
insert into public.users (id, email, display_name, employee_id, is_owner) values
  ('00000000-0000-4000-8000-000000000701', 'admin@dm-erp.test', '김가상(대표·가상)', '00000000-0000-4000-8000-000000000501', true),
  ('00000000-0000-4000-8000-000000000702', 'manager@dm-erp.test', '이테스트(정비팀장·가상)', '00000000-0000-4000-8000-000000000502', false),
  ('00000000-0000-4000-8000-000000000703', 'staff@dm-erp.test', '박예시(사원·가상)', '00000000-0000-4000-8000-000000000503', false)
on conflict (id) do nothing;

insert into public.user_roles (user_id, role, department_id) values
  ('00000000-0000-4000-8000-000000000701', 'admin', null),
  ('00000000-0000-4000-8000-000000000702', 'manager', '00000000-0000-4000-8000-000000000402'),
  ('00000000-0000-4000-8000-000000000703', 'staff', null)
on conflict do nothing;

-- 완료 기준 확인용 회사정보 이력 (가상 값)
--   2026-01-01: 대표자·사업자번호를 가상 값으로 채운 행 (발행 테스트용)
--   2027-01-01: 상호 변경 '디엠오토컴플렉스' 가상 시행일
insert into public.company_profiles
  (id, legal_name, trade_name, english_name, corp_type, biz_no, ceo_name, biz_type, biz_item, capital, phone, effective_from, note)
values
  ('00000000-0000-4000-8000-000000000202', '주식회사 디엠공업사', '서초정비사업소', 'DM AUTO INDUSTRY', '주식회사',
   '000-00-00000', '김가상', '서비스업 등', '자동차정비업 등', 50000000, '02-000-0000', '2026-01-01',
   '[개발용 가상 값] 대표자·사업자번호·전화는 가상'),
  ('00000000-0000-4000-8000-000000000203', '주식회사 디엠오토컴플렉스', '서초정비사업소', 'DM AUTO COMPLEX', '주식회사',
   '000-00-00000', '김가상', '서비스업 등', '자동차정비업 등', 50000000, '02-000-0000', '2027-01-01',
   '[개발용 가상 시행일] 상호 변경 확인용')
on conflict (id) do nothing;

update public.sites set address_detail = '00-0 (가상 상세주소)', phone = '02-000-0000'
where id = '00000000-0000-4000-8000-000000000102' and address_detail is null;
update public.sites set address_detail = '00-0 (가상 상세주소)', phone = '02-000-0001'
where id = '00000000-0000-4000-8000-000000000101' and address_detail is null;

insert into public.bank_accounts (id, purpose, bank_name, account_no, holder, effective_from) values
  ('00000000-0000-4000-8000-000000000801', '대금수령', '가상은행', '000-000000-00-000', '주식회사 디엠공업사', '2026-01-01')
on conflict (id) do nothing;
