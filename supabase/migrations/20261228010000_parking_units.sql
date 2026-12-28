-- 건물에서 받은 호수별 주차 대수와 요금. 사무실을 빼면 마지막 달(until_month)을 적고, 그다음 달부터 계산에서 빠진다.
create table public.parking_units (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  name text not null check (char_length(name) between 1 and 30),
  fee integer not null default 0 check (fee between 0 and 10000000),
  quota integer not null default 0 check (quota between 0 and 100),
  -- 주차증 없이 상가 안에 세울 수 있는 대수
  indoor integer not null default 0 check (indoor between 0 and 100),
  until_month text check (until_month ~ '^20\d\d-(0[1-9]|1[0-2])$'),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index parking_units_name_key on public.parking_units (name) where deleted_at is null;
create trigger parking_units_updated_at before update on public.parking_units for each row execute function public.set_updated_at();
create trigger parking_units_audit after insert or update or delete on public.parking_units for each row execute function public.write_audit_log();
alter table public.parking_units enable row level security;
revoke all on public.parking_units from anon, authenticated;
grant select, insert on public.parking_units to authenticated;
grant update (name, fee, quota, indoor, until_month, deleted_at) on public.parking_units to authenticated;
create policy parking_units_select on public.parking_units for select to authenticated using ((select public.has_role('admin')));
create policy parking_units_insert on public.parking_units for insert to authenticated with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy parking_units_update on public.parking_units for update to authenticated using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));
