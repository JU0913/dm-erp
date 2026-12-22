-- 디엠공업사 ERP 1주차 핵심 스키마
-- 규칙: docs/PLAN.md §3, CLAUDE.md "데이터 규칙"
--   * 모든 업무 테이블: id, site_id, created_by, created_at, updated_at, deleted_at
--   * 하드 삭제 금지(soft delete), 모든 변경은 audit_logs 에 기록
--   * 주민등록번호 컬럼은 만들지 않는다

set check_function_bodies = off;
alter database postgres set timezone to 'Asia/Seoul';

-- ---------------------------------------------------------------------------
-- 열거형
-- ---------------------------------------------------------------------------
create type public.app_role as enum ('admin', 'manager', 'staff');
create type public.site_status as enum ('이전', '운영', '예정');
create type public.sensitive_area as enum ('payroll', 'labor_contract', 'health_check', 'accident', 'litigation');
create type public.document_status as enum ('draft', 'issued', 'superseded', 'void');
create type public.template_status as enum ('ready', 'soon');

-- ---------------------------------------------------------------------------
-- 사용자 (Supabase Auth 와 1:1). 관리자가 이메일로 먼저 등록하고, 같은 이메일로 로그인하면 연결된다.
-- ---------------------------------------------------------------------------
create table public.users (
  id            uuid primary key default gen_random_uuid(),
  site_id       uuid,
  auth_user_id  uuid unique references auth.users (id) on delete set null,
  email         text not null,
  display_name  text not null,
  employee_id   uuid,
  is_owner      boolean not null default false, -- 대표: 민감 영역 자동 조회
  is_active     boolean not null default true,
  created_by    uuid,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
create unique index users_email_uniq on public.users (lower(email)) where deleted_at is null;

-- ---------------------------------------------------------------------------
-- 권한 도우미 함수 (RLS 에서 사용). security definer 로 RLS 재귀를 피한다.
-- ---------------------------------------------------------------------------
create or replace function public.current_app_user_id()
returns uuid language sql stable security definer set search_path = public as $$
  select u.id from public.users u
  where u.auth_user_id = auth.uid() and u.is_active and u.deleted_at is null
  limit 1
$$;

-- 기본값용: 로그인 사용자가 없으면(시드, 서비스 키) null
alter table public.users alter column created_by set default public.current_app_user_id();

create table public.sites (
  id            uuid primary key default gen_random_uuid(),
  site_id       uuid, -- 공통 컬럼 규칙상 존재(사업장 자신은 null)
  name          text not null,
  kind          text not null default '사업소',
  address       text,
  address_detail text,
  phone         text,
  status        public.site_status not null default '운영',
  opened_on     date,
  closed_on     date,
  note          text,
  sort          int not null default 0,
  created_by    uuid default public.current_app_user_id(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz
);
alter table public.users add constraint users_site_fk foreign key (site_id) references public.sites (id);
alter table public.users add constraint users_created_by_fk foreign key (created_by) references public.users (id);
alter table public.sites add constraint sites_created_by_fk foreign key (created_by) references public.users (id);

create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  site_id     uuid references public.sites (id),
  name        text not null,
  parent_id   uuid references public.departments (id),
  sort        int not null default 0,
  created_by  uuid default public.current_app_user_id() references public.users (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);

create table public.employees (
  id             uuid primary key default gen_random_uuid(),
  site_id        uuid references public.sites (id),
  name           text not null,
  department_id  uuid references public.departments (id),
  position       text,          -- 직위
  job_title      text,          -- 직책
  employment_type text,         -- 정규직, 계약직 등
  hired_on       date,
  left_on        date,
  phone          text,
  email          text,
  created_by     uuid default public.current_app_user_id() references public.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
alter table public.users add constraint users_employee_fk foreign key (employee_id) references public.employees (id);

create table public.user_roles (
  id             uuid primary key default gen_random_uuid(),
  site_id        uuid references public.sites (id),
  user_id        uuid not null references public.users (id),
  role           public.app_role not null,
  department_id  uuid references public.departments (id), -- manager 의 담당 부서
  created_by     uuid default public.current_app_user_id() references public.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create unique index user_roles_uniq on public.user_roles
  (user_id, role, coalesce(department_id, '00000000-0000-0000-0000-000000000000'::uuid)) where deleted_at is null;

create table public.sensitive_grants (
  id          uuid primary key default gen_random_uuid(),
  site_id     uuid references public.sites (id),
  user_id     uuid not null references public.users (id),
  area        public.sensitive_area not null,
  created_by  uuid default public.current_app_user_id() references public.users (id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  deleted_at  timestamptz
);
create unique index sensitive_grants_uniq on public.sensitive_grants (user_id, area) where deleted_at is null;

create or replace function public.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.user_roles r
    where r.user_id = public.current_app_user_id() and r.role = p_role and r.deleted_at is null
  )
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('admin')
$$;

create or replace function public.is_manager_or_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.has_role('admin') or public.has_role('manager')
$$;

create or replace function public.is_app_user()
returns boolean language sql stable security definer set search_path = public as $$
  select public.current_app_user_id() is not null
$$;

create or replace function public.has_grant(p_area public.sensitive_area)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.users u where u.id = public.current_app_user_id() and u.is_owner)
      or exists (
        select 1 from public.sensitive_grants g
        where g.user_id = public.current_app_user_id() and g.area = p_area and g.deleted_at is null
      )
$$;

create or replace function public.my_employee_id()
returns uuid language sql stable security definer set search_path = public as $$
  select u.employee_id from public.users u where u.id = public.current_app_user_id()
$$;

create or replace function public.my_department_ids()
returns setof uuid language sql stable security definer set search_path = public as $$
  select r.department_id from public.user_roles r
  where r.user_id = public.current_app_user_id() and r.role = 'manager'
    and r.department_id is not null and r.deleted_at is null
$$;

-- ---------------------------------------------------------------------------
-- 회사정보 (시행일 이력)
-- ---------------------------------------------------------------------------
create table public.company_profiles (
  id             uuid primary key default gen_random_uuid(),
  site_id        uuid references public.sites (id),
  legal_name     text not null,  -- 법인명(상호)
  trade_name     text,           -- 사업소명
  english_name   text,
  corp_type      text,           -- 주식회사 등
  biz_no         text,           -- 사업자등록번호
  corp_reg_no    text,           -- 법인등록번호
  ceo_name       text,
  biz_type       text,           -- 업태
  biz_item       text,           -- 종목
  capital        bigint,
  founded_on     date,
  phone          text,
  fax            text,
  email          text,
  hq_address     text,           -- 본점 소재지(등기 기준)
  effective_from date not null,
  note           text,
  created_by     uuid default public.current_app_user_id() references public.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create unique index company_profiles_eff_uniq on public.company_profiles (effective_from) where deleted_at is null;

create table public.files (
  id             uuid primary key default gen_random_uuid(),
  site_id        uuid references public.sites (id),
  bucket         text not null,
  path           text not null,
  mime           text not null,
  size           bigint not null,
  sha256         text,
  original_name  text,
  drive_file_id  text,          -- 8주차 Google Drive 연동
  created_by     uuid default public.current_app_user_id() references public.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  unique (bucket, path)
);

create table public.brand_assets (
  id             uuid primary key default gen_random_uuid(),
  site_id        uuid references public.sites (id),
  logo_file_id   uuid references public.files (id),
  seal_file_id   uuid references public.files (id),   -- 법인 직인
  primary_color  text not null default '#F97316',
  effective_from date not null,
  note           text,
  created_by     uuid default public.current_app_user_id() references public.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create unique index brand_assets_eff_uniq on public.brand_assets (effective_from) where deleted_at is null;

create table public.bank_accounts (
  id             uuid primary key default gen_random_uuid(),
  site_id        uuid references public.sites (id),
  purpose        text not null default '대금수령',
  bank_name      text,
  account_no     text,
  holder         text,
  is_default     boolean not null default true,
  effective_from date not null,
  ended_on       date,
  created_by     uuid default public.current_app_user_id() references public.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz
);
create unique index bank_accounts_eff_uniq on public.bank_accounts (purpose, effective_from) where deleted_at is null;

create table public.approval_lines (
  id                uuid primary key default gen_random_uuid(),
  site_id           uuid references public.sites (id),
  doc_type          text not null,
  step              int not null,
  approver_user_id  uuid references public.users (id),
  created_by        uuid default public.current_app_user_id() references public.users (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);

-- ---------------------------------------------------------------------------
-- 양식과 문서
-- ---------------------------------------------------------------------------
create table public.document_templates (
  id                uuid primary key default gen_random_uuid(),
  site_id           uuid references public.sites (id),
  key               text not null unique,
  name              text not null,
  category          text not null,
  number_prefix     text not null,
  sensitive_area    public.sensitive_area,
  issue_roles       public.app_role[] not null default '{admin}',
  required_context  text[] not null default '{}', -- 발행 전에 반드시 채워져야 하는 회사·사업장 값
  status            public.template_status not null default 'soon',
  sort              int not null default 0,
  description       text,
  created_by        uuid default public.current_app_user_id() references public.users (id),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  deleted_at        timestamptz
);

create table public.template_versions (
  id             uuid primary key default gen_random_uuid(),
  site_id        uuid references public.sites (id),
  template_id    uuid not null references public.document_templates (id),
  version        int not null,
  body_html      text not null,
  fields_schema  jsonb not null default '[]',
  print_css      text not null default '',
  published_at   timestamptz,
  created_by     uuid default public.current_app_user_id() references public.users (id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  deleted_at     timestamptz,
  unique (template_id, version)
);

create table public.documents (
  id                   uuid primary key default gen_random_uuid(),
  site_id              uuid not null references public.sites (id),
  template_id          uuid not null references public.document_templates (id),
  template_version_id  uuid not null references public.template_versions (id),
  doc_no               text,
  title                text,
  issued_on            date not null default (now() at time zone 'Asia/Seoul')::date,
  status               public.document_status not null default 'draft',
  input                jsonb not null default '{}',
  snapshot             jsonb,
  pdf_file_id          uuid references public.files (id),
  revision_of_id       uuid references public.documents (id),
  root_document_id     uuid references public.documents (id),
  revision_no          int not null default 0,
  subject_employee_id  uuid references public.employees (id),
  issued_by            uuid references public.users (id),
  issued_at            timestamptz,
  void_reason          text,
  created_by           uuid default public.current_app_user_id() references public.users (id),
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  deleted_at           timestamptz
);
create unique index documents_doc_no_uniq on public.documents (doc_no) where doc_no is not null;
create index documents_template_idx on public.documents (template_id, issued_on desc);

create table public.doc_number_counters (
  template_id  uuid not null references public.document_templates (id),
  year         int not null,
  last_seq     int not null default 0,
  primary key (template_id, year)
);

create table public.audit_logs (
  id             bigint generated always as identity primary key,
  actor_id       uuid,
  actor_auth_id  uuid,
  table_name     text not null,
  row_id         uuid,
  action         text not null,
  before         jsonb,
  after          jsonb,
  at             timestamptz not null default now()
);
create index audit_logs_row_idx on public.audit_logs (table_name, row_id, at desc);
create index audit_logs_at_idx on public.audit_logs (at desc);

-- ---------------------------------------------------------------------------
-- 공통 트리거: updated_at, 감사 기록, 하드 삭제 금지
-- ---------------------------------------------------------------------------
create or replace function public.tg_set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create or replace function public.tg_audit()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_action text := lower(tg_op);
  v_before jsonb;
  v_after  jsonb;
begin
  if tg_op = 'INSERT' then
    v_after := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_before := to_jsonb(old);
    v_after := to_jsonb(new);
    if (v_after ->> 'deleted_at') is not null and (v_before ->> 'deleted_at') is null then
      v_action := 'soft_delete';
    end if;
  else
    v_before := to_jsonb(old);
  end if;
  insert into public.audit_logs (actor_id, actor_auth_id, table_name, row_id, action, before, after)
  values (public.current_app_user_id(), auth.uid(), tg_table_name,
          coalesce((v_after ->> 'id')::uuid, (v_before ->> 'id')::uuid), v_action, v_before, v_after);
  return coalesce(new, old);
end $$;

create or replace function public.tg_forbid_delete()
returns trigger language plpgsql as $$
begin
  raise exception '삭제할 수 없습니다. deleted_at 을 채워 soft delete 하세요. (%)', tg_table_name
    using errcode = 'P0001';
end $$;

do $$
declare t text;
begin
  foreach t in array array[
    'users','sites','departments','employees','user_roles','sensitive_grants',
    'company_profiles','files','brand_assets','bank_accounts','approval_lines',
    'document_templates','template_versions','documents'
  ] loop
    execute format('create trigger %I_updated before update on public.%I for each row execute function public.tg_set_updated_at()', t, t);
    execute format('create trigger %I_audit after insert or update or delete on public.%I for each row execute function public.tg_audit()', t, t);
    execute format('create trigger %I_no_delete before delete on public.%I for each row execute function public.tg_forbid_delete()', t, t);
  end loop;
end $$;

create or replace function public.tg_audit_logs_readonly()
returns trigger language plpgsql as $$
begin
  raise exception '변경 기록은 수정하거나 삭제할 수 없습니다.' using errcode = 'P0001';
end $$;
create trigger audit_logs_readonly before update or delete on public.audit_logs
  for each row execute function public.tg_audit_logs_readonly();

-- 발행된 양식 버전은 수정 불가
create or replace function public.tg_template_version_immutable()
returns trigger language plpgsql as $$
begin
  if old.published_at is not null and (
       new.body_html is distinct from old.body_html
    or new.fields_schema is distinct from old.fields_schema
    or new.print_css is distinct from old.print_css
    or new.version is distinct from old.version
    or new.template_id is distinct from old.template_id) then
    raise exception '게시된 양식 버전은 수정할 수 없습니다. 새 버전을 만드세요.' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger template_versions_immutable before update on public.template_versions
  for each row execute function public.tg_template_version_immutable();

-- 발행된 문서는 수정 불가 (상태 변경, PDF 연결만 허용)
create or replace function public.tg_document_immutable()
returns trigger language plpgsql as $$
begin
  if old.status = 'draft' then
    return new;
  end if;
  if new.doc_no is distinct from old.doc_no
     or new.input is distinct from old.input
     or new.snapshot is distinct from old.snapshot
     or new.template_version_id is distinct from old.template_version_id
     or new.template_id is distinct from old.template_id
     or new.site_id is distinct from old.site_id
     or new.issued_on is distinct from old.issued_on
     or new.issued_by is distinct from old.issued_by
     or new.issued_at is distinct from old.issued_at
     or new.revision_of_id is distinct from old.revision_of_id
     or new.revision_no is distinct from old.revision_no
     or new.title is distinct from old.title
     or new.deleted_at is distinct from old.deleted_at
     or (old.pdf_file_id is not null and new.pdf_file_id is distinct from old.pdf_file_id) then
    raise exception '발행된 문서는 수정할 수 없습니다. 개정본을 만드세요.' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status and not (
       (old.status = 'issued' and new.status in ('superseded', 'void'))) then
    raise exception '허용되지 않는 문서 상태 변경입니다: % → %', old.status, new.status using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger documents_immutable before update on public.documents
  for each row execute function public.tg_document_immutable();

-- ---------------------------------------------------------------------------
-- Auth 연결: 관리자가 등록한 이메일로 로그인하면 users.auth_user_id 를 채운다
-- ---------------------------------------------------------------------------
create or replace function public.tg_link_auth_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update public.users set auth_user_id = new.id
  where lower(email) = lower(new.email) and auth_user_id is null and deleted_at is null;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.tg_link_auth_user();

create or replace function public.tg_users_link_existing_auth()
returns trigger language plpgsql security definer set search_path = public, auth as $$
begin
  if new.auth_user_id is null then
    select a.id into new.auth_user_id from auth.users a where lower(a.email) = lower(new.email) limit 1;
  end if;
  return new;
end $$;
create trigger users_link_existing_auth before insert on public.users
  for each row execute function public.tg_users_link_existing_auth();

-- ---------------------------------------------------------------------------
-- 문서 컨텍스트: 발행일 기준 유효한 회사·로고·계좌 + 선택 사업장
-- ---------------------------------------------------------------------------
create or replace function public.document_context(p_site_id uuid, p_on date)
returns jsonb language plpgsql stable security definer set search_path = public as $$
declare
  v_company jsonb;
  v_brand   jsonb;
  v_bank    jsonb;
  v_site    jsonb;
begin
  if not public.is_app_user() and auth.role() <> 'service_role' then
    raise exception '권한이 없습니다.' using errcode = '42501';
  end if;

  select jsonb_build_object(
           'profile_id', c.id, 'effective_from', c.effective_from,
           'legal_name', c.legal_name, 'trade_name', c.trade_name, 'english_name', c.english_name,
           'corp_type', c.corp_type, 'biz_no', c.biz_no, 'corp_reg_no', c.corp_reg_no,
           'ceo_name', c.ceo_name, 'biz_type', c.biz_type, 'biz_item', c.biz_item,
           'capital', c.capital, 'founded_on', c.founded_on, 'phone', c.phone, 'fax', c.fax,
           'email', c.email, 'hq_address', c.hq_address)
    into v_company
  from public.company_profiles c
  where c.deleted_at is null and c.effective_from <= p_on
  order by c.effective_from desc limit 1;

  select jsonb_build_object(
           'asset_id', b.id, 'effective_from', b.effective_from,
           'logo_file_id', b.logo_file_id, 'seal_file_id', b.seal_file_id,
           'primary_color', b.primary_color)
    into v_brand
  from public.brand_assets b
  where b.deleted_at is null and b.effective_from <= p_on
  order by b.effective_from desc limit 1;

  select jsonb_build_object(
           'account_id', a.id, 'purpose', a.purpose, 'bank_name', a.bank_name,
           'account_no', a.account_no, 'holder', a.holder)
    into v_bank
  from public.bank_accounts a
  where a.deleted_at is null and a.is_default and a.effective_from <= p_on
    and (a.ended_on is null or a.ended_on >= p_on)
  order by a.effective_from desc limit 1;

  select jsonb_build_object(
           'site_id', s.id, 'name', s.name, 'kind', s.kind, 'address', s.address,
           'address_detail', s.address_detail,
           'full_address', nullif(trim(concat_ws(' ', s.address, s.address_detail)), ''),
           'phone', s.phone, 'status', s.status)
    into v_site
  from public.sites s
  where s.id = p_site_id and s.deleted_at is null;

  return jsonb_build_object(
    'company', coalesce(v_company, '{}'::jsonb),
    'brand',   coalesce(v_brand, '{}'::jsonb),
    'bank',    coalesce(v_bank, '{}'::jsonb),
    'site',    coalesce(v_site, '{}'::jsonb),
    'on',      p_on
  );
end $$;

-- ---------------------------------------------------------------------------
-- 문서 접근 판단
-- ---------------------------------------------------------------------------
create or replace function public.can_read_document(p_doc public.documents)
returns boolean language plpgsql stable security definer set search_path = public as $$
declare
  v_area public.sensitive_area;
  v_me   uuid := public.current_app_user_id();
begin
  if v_me is null then return false; end if;
  select t.sensitive_area into v_area from public.document_templates t where t.id = p_doc.template_id;
  if v_area is not null and not public.has_grant(v_area) then
    return false;
  end if;
  if public.is_admin() then return true; end if;
  if p_doc.created_by = v_me then return true; end if;
  if p_doc.status <> 'draft' and p_doc.subject_employee_id is not null
     and p_doc.subject_employee_id = public.my_employee_id() then
    return true;
  end if;
  if p_doc.status <> 'draft' and public.has_role('manager') then
    -- 담당 부서 직원이 대상이거나, 담당 부서 직원이 작성한 문서
    if exists (select 1 from public.employees e
               where e.id = p_doc.subject_employee_id and e.department_id in (select public.my_department_ids())) then
      return true;
    end if;
    if exists (select 1 from public.users u join public.employees e on e.id = u.employee_id
               where u.id = p_doc.created_by and e.department_id in (select public.my_department_ids())) then
      return true;
    end if;
  end if;
  return false;
end $$;

create or replace function public.can_issue_template(p_template_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.document_templates t
    where t.id = p_template_id and t.deleted_at is null
      and exists (
        select 1 from public.user_roles r
        where r.user_id = public.current_app_user_id() and r.deleted_at is null and r.role = any (t.issue_roles))
      and (t.sensitive_area is null or public.has_grant(t.sensitive_area))
  )
$$;

-- ---------------------------------------------------------------------------
-- 발행: 컨텍스트 조회 → 필수값 확인 → 번호 부여 → snapshot 고정 (한 트랜잭션)
-- ---------------------------------------------------------------------------
create or replace function public.issue_document(p_document_id uuid)
returns public.documents language plpgsql security definer set search_path = public as $$
declare
  v_doc      public.documents;
  v_tpl      public.document_templates;
  v_ver      public.template_versions;
  v_root     public.documents;
  v_ctx      jsonb;
  v_missing  text[] := '{}';
  v_path     text;
  v_field    jsonb;
  v_val      jsonb;
  v_year     int;
  v_seq      int;
  v_doc_no   text;
  v_me       uuid := public.current_app_user_id();
  v_me_name  text;
begin
  if v_me is null then
    raise exception '권한이 없습니다.' using errcode = '42501';
  end if;

  select * into v_doc from public.documents where id = p_document_id and deleted_at is null for update;
  if not found then
    raise exception '문서를 찾을 수 없습니다.' using errcode = 'P0002';
  end if;
  if v_doc.status <> 'draft' then
    raise exception '이미 발행된 문서입니다.' using errcode = 'P0001';
  end if;
  if v_doc.created_by is distinct from v_me and not public.is_admin() then
    raise exception '작성자 또는 관리자만 발행할 수 있습니다.' using errcode = '42501';
  end if;
  if not public.can_issue_template(v_doc.template_id) then
    raise exception '이 양식을 발행할 권한이 없습니다.' using errcode = '42501';
  end if;

  select * into v_tpl from public.document_templates where id = v_doc.template_id;
  select * into v_ver from public.template_versions where id = v_doc.template_version_id;
  if v_ver.published_at is null then
    raise exception '게시되지 않은 양식 버전입니다.' using errcode = 'P0001';
  end if;

  v_ctx := public.document_context(v_doc.site_id, v_doc.issued_on);

  -- 필수 회사·사업장 값
  foreach v_path in array v_tpl.required_context loop
    if coalesce(trim(v_ctx #>> string_to_array(v_path, '.')), '') = '' then
      v_missing := v_missing || v_path;
    end if;
  end loop;
  -- 필수 입력값
  for v_field in select * from jsonb_array_elements(v_ver.fields_schema) loop
    if coalesce((v_field ->> 'required')::boolean, false) then
      v_val := v_doc.input -> (v_field ->> 'key');
      if v_val is null or v_val = 'null'::jsonb or v_val = '""'::jsonb
         or (jsonb_typeof(v_val) = 'string' and trim(v_val #>> '{}') = '') then
        v_missing := v_missing || ('input.' || (v_field ->> 'key'));
      end if;
    end if;
  end loop;
  if array_length(v_missing, 1) > 0 then
    raise exception 'MISSING_FIELDS:%', array_to_string(v_missing, ',') using errcode = 'P0001';
  end if;

  -- 문서번호
  if v_doc.revision_of_id is null then
    v_year := extract(year from v_doc.issued_on)::int;
    insert into public.doc_number_counters as c (template_id, year, last_seq)
    values (v_doc.template_id, v_year, 1)
    on conflict (template_id, year) do update set last_seq = c.last_seq + 1
    returning last_seq into v_seq;
    v_doc_no := v_tpl.number_prefix || '-' || v_year || '-' || lpad(v_seq::text, 4, '0');
  else
    select * into v_root from public.documents where id = v_doc.root_document_id;
    v_doc_no := v_root.doc_no || '-R' || v_doc.revision_no;
    update public.documents set status = 'superseded'
    where id = v_doc.revision_of_id and status = 'issued';
    if not found then
      raise exception '원본 문서가 발행 상태가 아니어서 개정본을 발행할 수 없습니다.' using errcode = 'P0001';
    end if;
  end if;

  select display_name into v_me_name from public.users where id = v_me;

  update public.documents set
    status = 'issued',
    doc_no = v_doc_no,
    issued_by = v_me,
    issued_at = now(),
    snapshot = v_ctx || jsonb_build_object(
      'input', v_doc.input,
      'template', jsonb_build_object('id', v_tpl.id, 'key', v_tpl.key, 'name', v_tpl.name,
                                     'version_id', v_ver.id, 'version', v_ver.version),
      'doc', jsonb_build_object('no', v_doc_no, 'issued_on', v_doc.issued_on,
                                'revision_no', v_doc.revision_no, 'title', v_doc.title),
      'issuer', jsonb_build_object('user_id', v_me, 'name', v_me_name),
      'issued_at', now())
  where id = p_document_id
  returning * into v_doc;

  return v_doc;
end $$;

-- 개정본 초안 만들기
create or replace function public.create_revision(p_document_id uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_doc   public.documents;
  v_ver   uuid;
  v_next  int;
  v_root  uuid;
  v_new   uuid;
begin
  select * into v_doc from public.documents where id = p_document_id and deleted_at is null;
  if not found or not public.can_read_document(v_doc) then
    raise exception '문서를 찾을 수 없습니다.' using errcode = 'P0002';
  end if;
  if v_doc.status <> 'issued' then
    raise exception '발행 상태의 최신 문서만 개정할 수 있습니다.' using errcode = 'P0001';
  end if;
  if not public.can_issue_template(v_doc.template_id) then
    raise exception '이 양식을 개정할 권한이 없습니다.' using errcode = '42501';
  end if;
  v_root := coalesce(v_doc.root_document_id, v_doc.id);

  select id into v_new from public.documents
  where root_document_id = v_root and status = 'draft' and deleted_at is null limit 1;
  if v_new is not null then
    return v_new; -- 이미 작성 중인 개정본
  end if;

  select v.id into v_ver from public.template_versions v
  where v.template_id = v_doc.template_id and v.published_at is not null and v.deleted_at is null
  order by v.version desc limit 1;

  select coalesce(max(revision_no), 0) + 1 into v_next from public.documents
  where (root_document_id = v_root or id = v_root);

  insert into public.documents (site_id, template_id, template_version_id, title, issued_on, input,
                                revision_of_id, root_document_id, revision_no, subject_employee_id)
  values (v_doc.site_id, v_doc.template_id, v_ver, v_doc.title,
          (now() at time zone 'Asia/Seoul')::date, v_doc.input,
          v_doc.id, v_root, v_next, v_doc.subject_employee_id)
  returning id into v_new;
  return v_new;
end $$;

-- 폐기 (관리자, 사유 필수)
create or replace function public.void_document(p_document_id uuid, p_reason text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception '관리자만 폐기할 수 있습니다.' using errcode = '42501';
  end if;
  if coalesce(trim(p_reason), '') = '' then
    raise exception '폐기 사유를 입력하세요.' using errcode = 'P0001';
  end if;
  update public.documents set status = 'void', void_reason = p_reason
  where id = p_document_id and status = 'issued';
  if not found then
    raise exception '발행 상태 문서만 폐기할 수 있습니다.' using errcode = 'P0001';
  end if;
end $$;

-- 양식 새 버전 게시 (관리자). 기존 버전은 그대로 두고 version+1 행을 만든다.
create or replace function public.publish_template_version(
  p_template_id uuid, p_body_html text, p_fields_schema jsonb, p_print_css text)
returns uuid language plpgsql security definer set search_path = public as $$
declare v_next int; v_id uuid;
begin
  if not public.is_admin() then
    raise exception '관리자만 양식을 수정할 수 있습니다.' using errcode = '42501';
  end if;
  select coalesce(max(version), 0) + 1 into v_next from public.template_versions where template_id = p_template_id;
  insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
  values (p_template_id, v_next, p_body_html, p_fields_schema, coalesce(p_print_css, ''), now())
  returning id into v_id;
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------
alter table public.users              enable row level security;
alter table public.sites              enable row level security;
alter table public.departments        enable row level security;
alter table public.employees          enable row level security;
alter table public.user_roles         enable row level security;
alter table public.sensitive_grants   enable row level security;
alter table public.company_profiles   enable row level security;
alter table public.files              enable row level security;
alter table public.brand_assets       enable row level security;
alter table public.bank_accounts      enable row level security;
alter table public.approval_lines     enable row level security;
alter table public.document_templates enable row level security;
alter table public.template_versions  enable row level security;
alter table public.documents          enable row level security;
alter table public.doc_number_counters enable row level security;
alter table public.audit_logs         enable row level security;

-- users
create policy users_select on public.users for select to authenticated
  using (public.is_app_user() or auth_user_id = auth.uid());
create policy users_insert on public.users for insert to authenticated with check (public.is_admin());
create policy users_update on public.users for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 역할·민감권한: 본인 것은 조회 가능, 변경은 관리자
create policy user_roles_select on public.user_roles for select to authenticated
  using (public.is_admin() or user_id = public.current_app_user_id());
create policy user_roles_write on public.user_roles for insert to authenticated with check (public.is_admin());
create policy user_roles_update on public.user_roles for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

create policy sensitive_grants_select on public.sensitive_grants for select to authenticated
  using (public.is_admin() or user_id = public.current_app_user_id());
create policy sensitive_grants_write on public.sensitive_grants for insert to authenticated with check (public.is_admin());
create policy sensitive_grants_update on public.sensitive_grants for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 회사 기준정보: 직원 전원 조회, 관리자만 변경
do $$
declare t text;
begin
  foreach t in array array['sites','departments','company_profiles','brand_assets','document_templates','template_versions','approval_lines'] loop
    execute format('create policy %I_select on public.%I for select to authenticated using (public.is_app_user())', t, t);
    execute format('create policy %I_insert on public.%I for insert to authenticated with check (public.is_admin())', t, t);
    execute format('create policy %I_update on public.%I for update to authenticated using (public.is_admin()) with check (public.is_admin())', t, t);
  end loop;
end $$;

-- 계좌: 관리자·부서담당 조회
create policy bank_accounts_select on public.bank_accounts for select to authenticated
  using (public.is_manager_or_admin());
create policy bank_accounts_insert on public.bank_accounts for insert to authenticated with check (public.is_admin());
create policy bank_accounts_update on public.bank_accounts for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 직원: 관리자 전체, 부서담당 자기 부서, 직원 본인
create policy employees_select on public.employees for select to authenticated
  using (
    public.is_admin()
    or (public.has_role('manager') and department_id in (select public.my_department_ids()))
    or id = public.my_employee_id()
  );
create policy employees_insert on public.employees for insert to authenticated with check (public.is_admin());
create policy employees_update on public.employees for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 파일 메타데이터: 직원 조회, 관리자 등록 (발행 PDF 는 서버가 서비스 키로 등록)
create policy files_select on public.files for select to authenticated using (public.is_app_user());
create policy files_insert on public.files for insert to authenticated with check (public.is_admin());
create policy files_update on public.files for update to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 문서
create policy documents_select on public.documents for select to authenticated
  using (deleted_at is null and public.can_read_document(documents));
create policy documents_insert on public.documents for insert to authenticated
  with check (
    public.is_app_user()
    and status = 'draft'
    and created_by = public.current_app_user_id()
    and revision_of_id is null
    and public.can_issue_template(template_id)
  );
-- 초안만, 작성자 본인 또는 관리자. 발행은 issue_document() 로만.
create policy documents_update on public.documents for update to authenticated
  using (status = 'draft' and (created_by = public.current_app_user_id() or public.is_admin()))
  with check (status = 'draft' and (created_by = public.current_app_user_id() or public.is_admin()));

-- 번호 카운터: 직접 접근 없음 (issue_document 전용)
-- 변경 기록: 관리자 조회만
create policy audit_logs_select on public.audit_logs for select to authenticated using (public.is_admin());

-- 함수 실행 권한: 익명 차단
revoke execute on all functions in schema public from anon, public;
grant execute on function
  public.current_app_user_id(), public.has_role(public.app_role), public.is_admin(),
  public.is_manager_or_admin(), public.is_app_user(), public.has_grant(public.sensitive_area),
  public.my_employee_id(), public.my_department_ids(),
  public.document_context(uuid, date), public.can_read_document(public.documents),
  public.can_issue_template(uuid), public.issue_document(uuid), public.create_revision(uuid),
  public.void_document(uuid, text), public.publish_template_version(uuid, text, jsonb, text)
  to authenticated, service_role;
revoke all on public.doc_number_counters from anon, authenticated;
revoke all on all tables in schema public from anon;

-- ---------------------------------------------------------------------------
-- Storage: brand(로고·직인), documents(발행 PDF). 모두 비공개.
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', false, 5242880, array['image/png', 'image/jpeg', 'image/svg+xml', 'image/webp']),
       ('documents', 'documents', false, 20971520, array['application/pdf'])
on conflict (id) do nothing;

create policy brand_read on storage.objects for select to authenticated
  using (bucket_id = 'brand' and public.is_app_user());
create policy brand_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'brand' and public.is_admin());
-- documents 버킷은 정책 없음: 서버가 문서 조회 권한을 확인한 뒤 서비스 키로만 읽고 쓴다.
