-- 1주차 2단계 마무리: 권한 함수, 사용자 관리, 민감 영역 권한, 변경 기록
-- 근거: docs/PLAN.md §3.2, §3.3, §5

-- ── 컬럼 보강 ────────────────────────────────────────────────
alter table public.allowed_emails
  add column display_name text not null default '' check (char_length(display_name) <= 50),
  add column updated_at timestamptz not null default now(),
  add column deleted_at timestamptz;
-- 초대한 사람의 계정이 지워져도 초대 기록은 남는다.
alter table public.allowed_emails drop constraint allowed_emails_created_by_fkey;
alter table public.allowed_emails alter column created_by set default auth.uid();

alter table public.profiles
  add column display_name text not null default '' check (char_length(display_name) <= 50);

create type public.sensitive_area as enum
  ('payroll', 'labor_contract', 'health_check', 'accident', 'litigation');

create table public.sensitive_grants (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  area public.sensitive_area not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index sensitive_grants_active_key
  on public.sensitive_grants (user_id, area) where deleted_at is null;

-- 기록은 대상이 사라져도 남아야 하므로 외래키를 걸지 않는다.
create table public.audit_logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id uuid,
  actor_email text,
  table_name text not null,
  row_id text not null,
  action text not null check (action in ('insert', 'update', 'delete', 'issue', 'print')),
  before jsonb,
  after jsonb
);
create index audit_logs_at_idx on public.audit_logs (at desc);
create index audit_logs_row_idx on public.audit_logs (table_name, row_id);

-- ── 권한 함수 ────────────────────────────────────────────────
-- 사용 중지(deleted_at)된 계정은 역할이 null이므로 모든 권한 검사에서 막힌다.
create function public.has_role(variadic roles public.user_role[])
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(public.current_user_role() = any (roles), false);
$$;

create function public.has_grant(wanted public.sensitive_area)
returns boolean language sql stable security definer set search_path = ''
as $$
  select public.current_user_role() is not null and exists (
    select 1 from public.sensitive_grants
    where user_id = auth.uid() and area = wanted and deleted_at is null
  );
$$;

-- ── 트리거 ──────────────────────────────────────────────────
create function public.set_updated_at()
returns trigger language plpgsql set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create function public.write_audit_log()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  old_row jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  new_row jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  this_row jsonb := coalesce(new_row, old_row);
begin
  insert into public.audit_logs (actor_id, actor_email, table_name, row_id, action, before, after)
  values (
    auth.uid(),
    (select email from public.profiles where id = auth.uid()),
    tg_table_name,
    coalesce(this_row ->> 'id', this_row ->> 'email'),
    lower(tg_op),
    old_row,
    new_row
  );
  return null;
end;
$$;

create function public.block_audit_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'audit_logs_immutable' using errcode = 'P0001';
end;
$$;

-- 자기 자신의 admin 해제와, admin이 한 명도 남지 않는 변경을 막는다.
create function public.protect_admin()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if old.role = 'admin' and old.deleted_at is null
     and (new.role <> 'admin' or new.deleted_at is not null) then
    -- 두 admin이 동시에 서로를 해제하는 경우를 막기 위해 순서대로 처리한다.
    perform pg_advisory_xact_lock(hashtext('protect_admin'));
    if old.id = auth.uid() then
      raise exception 'cannot_demote_self' using errcode = 'P0001';
    end if;
    if not exists (
      select 1 from public.profiles
      where role = 'admin' and deleted_at is null and id <> old.id
    ) then
      raise exception 'last_admin' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  invite public.allowed_emails;
begin
  select * into invite
  from public.allowed_emails
  where email = lower(new.email) and deleted_at is null;

  if not found then
    raise exception 'not_invited' using errcode = 'P0001';
  end if;

  insert into public.profiles (id, email, role, display_name)
  values (new.id, invite.email, invite.role, invite.display_name);
  return new;
end;
$$;

create trigger profiles_protect_admin before update on public.profiles
  for each row execute function public.protect_admin();

create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
create trigger allowed_emails_updated_at before update on public.allowed_emails
  for each row execute function public.set_updated_at();
create trigger sensitive_grants_updated_at before update on public.sensitive_grants
  for each row execute function public.set_updated_at();

create trigger profiles_audit after insert or update or delete on public.profiles
  for each row execute function public.write_audit_log();
create trigger allowed_emails_audit after insert or update or delete on public.allowed_emails
  for each row execute function public.write_audit_log();
create trigger sensitive_grants_audit after insert or update or delete on public.sensitive_grants
  for each row execute function public.write_audit_log();

create trigger audit_logs_immutable before update or delete on public.audit_logs
  for each row execute function public.block_audit_change();
create trigger audit_logs_no_truncate before truncate on public.audit_logs
  for each statement execute function public.block_audit_change();

-- ── RLS ─────────────────────────────────────────────────────
alter table public.sensitive_grants enable row level security;
alter table public.audit_logs enable row level security;

drop policy profiles_select_self_or_admin on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.has_role('admin')));
create policy profiles_update on public.profiles for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

create policy allowed_emails_select on public.allowed_emails for select to authenticated
  using ((select public.has_role('admin')));
create policy allowed_emails_insert on public.allowed_emails for insert to authenticated
  with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy allowed_emails_update on public.allowed_emails for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

create policy sensitive_grants_select on public.sensitive_grants for select to authenticated
  using (user_id = (select auth.uid()) or (select public.has_role('admin')));
create policy sensitive_grants_insert on public.sensitive_grants for insert to authenticated
  with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy sensitive_grants_update on public.sensitive_grants for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.has_role('admin')));

-- ── 테이블·함수 권한 ─────────────────────────────────────────
-- 기본 부여값에 기대지 않고 필요한 것만 연다. DELETE는 아무에게도 주지 않는다(soft delete).
revoke all on public.profiles, public.allowed_emails, public.sensitive_grants, public.audit_logs
  from anon, authenticated;
revoke insert, update, delete, truncate on public.audit_logs from service_role;

grant select on public.profiles, public.allowed_emails, public.sensitive_grants, public.audit_logs
  to authenticated;
grant update (role, display_name, deleted_at) on public.profiles to authenticated;
grant insert (email, role, display_name) on public.allowed_emails to authenticated;
grant update (role, display_name, deleted_at) on public.allowed_emails to authenticated;
grant insert (user_id, area) on public.sensitive_grants to authenticated;
grant update (deleted_at) on public.sensitive_grants to authenticated;

revoke execute on function
  public.current_user_role(), public.has_role(public.user_role[]), public.has_grant(public.sensitive_area),
  public.handle_new_user(), public.write_audit_log(), public.protect_admin(),
  public.set_updated_at(), public.block_audit_change()
  from public, anon, authenticated;
grant execute on function
  public.current_user_role(), public.has_role(public.user_role[]), public.has_grant(public.sensitive_area)
  to authenticated;
