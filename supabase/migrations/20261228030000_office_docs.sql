-- ERP에서 직접 쓰는 회사 문서의 내용. 고치면 덮어쓰지 않고 새 줄을 쌓아 이전 내용을 남긴다.
--   policy       안전보건 경영방침
--   goals        해마다의 안전보건 목표(year)
--   org          안전보건 조직도와 업무분장
--   staff-order  직원명부의 부서·직급 순서
create table public.office_docs (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  key text not null check (key in ('policy', 'goals', 'org', 'staff-order')),
  year int check (year between 2020 and 2100),
  effective_on date not null,
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) < 40000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint office_docs_goals_year check ((key = 'goals') = (year is not null))
);
create index office_docs_key_idx on public.office_docs (key, year, created_at desc) where deleted_at is null;
create trigger office_docs_updated_at before update on public.office_docs for each row execute function public.set_updated_at();
create trigger office_docs_audit after insert or update or delete on public.office_docs for each row execute function public.write_audit_log();
alter table public.office_docs enable row level security;
revoke all on public.office_docs from anon, authenticated;
grant select, insert on public.office_docs to authenticated;
-- 내용은 고칠 수 없다. 잘못 넣은 판을 지우기만 한다.
grant update (deleted_at) on public.office_docs to authenticated;
create policy office_docs_select on public.office_docs for select to authenticated using ((select public.has_role('admin')));
create policy office_docs_insert on public.office_docs for insert to authenticated with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy office_docs_update on public.office_docs for update to authenticated using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));
