-- 1주차 2단계: 초대된 사람만 가입, 역할(admin/manager/staff), RLS
-- 근거: docs/PLAN.md §5, CLAUDE.md 권한과 보안

create type public.user_role as enum ('admin', 'manager', 'staff');

-- 초대 명단. 이 표에 없는 이메일은 로그인 계정을 만들 수 없다.
create table public.allowed_emails (
  email text primary key check (email = lower(email)),
  role public.user_role not null default 'staff',
  created_at timestamptz not null default now(),
  created_by uuid references auth.users (id)
);

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  role public.user_role not null default 'staff',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

alter table public.allowed_emails enable row level security;
alter table public.profiles enable row level security;

-- 초대 명단은 클라이언트에서 직접 읽거나 쓸 수 없다(정책 없음 = 차단). 서버에서 service_role로만 다룬다.

-- 현재 사용자 역할 조회 (RLS 정책에서 재귀 없이 쓰기 위해 security definer)
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = ''
as $$
  select role from public.profiles where id = auth.uid() and deleted_at is null;
$$;

-- 가입 시 초대 명단 확인 후 프로필 생성. 초대되지 않았으면 가입을 막는다.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  invited_role public.user_role;
begin
  select role into invited_role
  from public.allowed_emails
  where email = lower(new.email);

  if invited_role is null then
    raise exception 'not_invited' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, email, role)
  values (new.id, lower(new.email), invited_role);

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 본인 프로필은 읽을 수 있고, admin은 모든 프로필을 읽는다. 쓰기 정책은 두지 않는다.
create policy profiles_select_self_or_admin on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.current_user_role() = 'admin');

-- 변경 이력(CLAUDE.md: 모든 변경은 audit_logs에 기록)은 후속 마이그레이션에서 추가한다.
