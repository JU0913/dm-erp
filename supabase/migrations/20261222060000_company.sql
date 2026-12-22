-- 1주차 3단계: 사업장, 법인정보, 로고·브랜드, 계좌
-- 근거: docs/PLAN.md §3.1, §3.2, §5
-- 시행일 이력 표(company_profiles, brand_assets, bank_accounts)는 내용을 고치지 않는다.
-- 바꾸려면 새 시행일 행을 추가하고, 잘못 넣은 행은 deleted_at으로 취소한다.

create table public.sites (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 100),
  kind text check (kind in ('본점', '사업소', '공장')),
  address text not null default '' check (char_length(address) <= 200),
  address_detail text not null default '' check (char_length(address_detail) <= 200),
  phone text not null default '' check (char_length(phone) <= 30),
  status text not null check (status in ('이전', '운영', '예정')),
  opened_on date,
  closed_on date,
  note text not null default '' check (char_length(note) <= 500),
  sort integer not null default 100,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint sites_dates_check check (closed_on >= opened_on)
);

create table public.files (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  storage_bucket text not null,
  storage_path text not null,
  mime text not null,
  size integer not null check (size > 0),
  sha256 text not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  unique (storage_bucket, storage_path)
);

create table public.company_profiles (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  effective_from date not null,
  legal_name text not null check (char_length(legal_name) between 1 and 100),
  trade_name text not null default '' check (char_length(trade_name) <= 100),
  english_name text not null default '' check (char_length(english_name) <= 100),
  corp_type text not null default '' check (char_length(corp_type) <= 50),
  biz_no text not null default '' check (biz_no ~ '^(\d{3}-\d{2}-\d{5})?$'),
  corp_reg_no text not null default '' check (corp_reg_no ~ '^(\d{6}-\d{7})?$'),
  ceo_name text not null default '' check (char_length(ceo_name) <= 50),
  biz_type text not null default '' check (char_length(biz_type) <= 100),
  biz_item text not null default '' check (char_length(biz_item) <= 100),
  capital bigint check (capital >= 0),
  founded_year smallint check (founded_year between 1900 and 2100),
  phone text not null default '' check (char_length(phone) <= 30),
  fax text not null default '' check (char_length(fax) <= 30),
  email text not null default '' check (char_length(email) <= 100),
  hq_address text not null default '' check (char_length(hq_address) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index company_profiles_effective_key
  on public.company_profiles (effective_from) where deleted_at is null;

create table public.brand_assets (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  effective_from date not null,
  logo_file_id uuid references public.files (id),
  seal_file_id uuid references public.files (id),
  primary_color text not null check (primary_color ~ '^#[0-9a-f]{6}$'),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index brand_assets_effective_key
  on public.brand_assets (effective_from) where deleted_at is null;

create table public.bank_accounts (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  purpose text not null check (char_length(purpose) between 1 and 50),
  effective_from date not null,
  bank_name text not null check (char_length(bank_name) between 1 and 50),
  account_no text not null check (account_no ~ '^[0-9-]{6,30}$'),
  holder text not null check (char_length(holder) between 1 and 100),
  ended_on date,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint bank_accounts_dates_check check (ended_on >= effective_from)
);
create unique index bank_accounts_effective_key
  on public.bank_accounts (purpose, effective_from) where deleted_at is null;

-- 같은 시행일로 다시 등록하면 이전 행을 취소하고 새 행을 넣는다(한 트랜잭션).
-- 화면에서는 대체 여부를 먼저 확인받는다.
create function public.supersede_same_date()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_table_name = 'bank_accounts' then
    update public.bank_accounts set deleted_at = now()
    where purpose = (to_jsonb(new) ->> 'purpose') and effective_from = new.effective_from and deleted_at is null;
  else
    execute format('update public.%I set deleted_at = now() where effective_from = $1 and deleted_at is null', tg_table_name)
      using new.effective_from;
  end if;
  return new;
end;
$$;
revoke execute on function public.supersede_same_date() from public, anon, authenticated;

create trigger company_profiles_supersede before insert on public.company_profiles
  for each row execute function public.supersede_same_date();
create trigger brand_assets_supersede before insert on public.brand_assets
  for each row execute function public.supersede_same_date();
create trigger bank_accounts_supersede before insert on public.bank_accounts
  for each row execute function public.supersede_same_date();

-- 공통: updated_at, 변경 기록, RLS, admin 쓰기 정책, 최소 권한
do $$
declare t text;
begin
  foreach t in array array['sites', 'files', 'company_profiles', 'brand_assets', 'bank_accounts'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t || '_audit', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_role(''admin'')) and created_by = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_role(''admin''))) with check ((select public.has_role(''admin'')))', t || '_update', t);
  end loop;

  foreach t in array array['sites', 'files', 'company_profiles', 'brand_assets'] loop
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_role(''admin'', ''manager'', ''staff'')))', t || '_select', t);
  end loop;
end;
$$;

create policy bank_accounts_select on public.bank_accounts for select to authenticated
  using ((select public.has_role('admin', 'manager')));

grant update (name, kind, address, address_detail, phone, status, opened_on, closed_on, note, sort, deleted_at)
  on public.sites to authenticated;
grant update (deleted_at) on public.company_profiles, public.brand_assets to authenticated;
grant update (deleted_at, ended_on) on public.bank_accounts to authenticated;

-- ── 파일 저장소 ──────────────────────────────────────────────
-- 비공개 버킷. 로고는 로그인한 사용자, 직인은 admin만 볼 수 있다. 올린 파일은 고치거나 지우지 않는다.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', false, 2097152, array['image/png', 'image/jpeg', 'image/webp']);

create policy brand_files_select on storage.objects for select to authenticated
  using (bucket_id = 'brand' and (
    (select public.has_role('admin'))
    or ((storage.foldername(name))[1] = 'logo' and (select public.has_role('manager', 'staff')))
  ));
create policy brand_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'brand' and (storage.foldername(name))[1] in ('logo', 'seal')
    and (select public.has_role('admin')));
