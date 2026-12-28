-- 건물 주차증 발급 신청서. 차량은 관리대장(work_records, menu='vehicles')에 있고, 여기에는 빈 양식과 달마다 신청한 내용을 둔다.
create table public.parking_forms (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  file_id uuid not null references public.files (id),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create table public.parking_requests (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  month text not null check (month ~ '^20\d\d-(0[1-9]|1[0-2])$'),
  -- 신청한 차량과 신청인. 칸의 뜻과 검사는 src/lib/parking.ts에 있다.
  request jsonb not null check (jsonb_typeof(request) = 'object' and octet_length(request::text) < 60000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index parking_requests_month_key on public.parking_requests (month) where deleted_at is null;

do $$
declare
  t text;
begin
  foreach t in array array['parking_forms', 'parking_requests'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t || '_audit', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_role(''admin'')))', t || '_select', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_role(''admin'')) and created_by = (select auth.uid()))', t || '_insert', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_role(''admin''))) with check ((select public.has_role(''admin'')))', t || '_update', t);
  end loop;
end;
$$;
grant update (deleted_at) on public.parking_forms to authenticated;
grant update (request, deleted_at) on public.parking_requests to authenticated;
