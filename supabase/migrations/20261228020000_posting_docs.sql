-- 게시·비치 서류 중 ERP에서 직접 만드는 것(비상연락망)의 내용. 붙인 기록과 파일은 관리대장(work_records, menu='postings')에 있다.
create table public.posting_docs (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  key text not null check (key in ('contacts')),
  body jsonb not null check (jsonb_typeof(body) = 'object' and octet_length(body::text) < 40000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index posting_docs_key on public.posting_docs (key) where deleted_at is null;
create trigger posting_docs_updated_at before update on public.posting_docs for each row execute function public.set_updated_at();
create trigger posting_docs_audit after insert or update or delete on public.posting_docs for each row execute function public.write_audit_log();
alter table public.posting_docs enable row level security;
revoke all on public.posting_docs from anon, authenticated;
grant select, insert on public.posting_docs to authenticated;
grant update (body, deleted_at) on public.posting_docs to authenticated;
create policy posting_docs_select on public.posting_docs for select to authenticated using ((select public.has_role('admin')));
create policy posting_docs_insert on public.posting_docs for insert to authenticated with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy posting_docs_update on public.posting_docs for update to authenticated using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));
