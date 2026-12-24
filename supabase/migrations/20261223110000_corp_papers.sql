-- 정관, 사업자등록증 같은 법인서류 파일. 바꿀 때마다 새로 올리고 예전 것은 이력으로 남긴다.
create table public.corp_papers (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  kind text not null check (kind in ('articles', 'business', 'registry', 'repair')),
  -- 정관은 시행(개정)한 날, 나머지는 발급받은 날.
  dated_on date not null,
  file_id uuid not null references public.files (id),
  note text not null default '' check (char_length(note) <= 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index corp_papers_kind_idx on public.corp_papers (kind, dated_on desc) where deleted_at is null;
create trigger corp_papers_updated_at before update on public.corp_papers for each row execute function public.set_updated_at();
create trigger corp_papers_audit after insert or update or delete on public.corp_papers for each row execute function public.write_audit_log();
alter table public.corp_papers enable row level security;
revoke all on public.corp_papers from anon, authenticated;
grant select, insert on public.corp_papers to authenticated;
grant update (deleted_at) on public.corp_papers to authenticated;
create policy corp_papers_select on public.corp_papers for select to authenticated using ((select public.has_role('admin')));
create policy corp_papers_insert on public.corp_papers for insert to authenticated
  with check ((select public.has_role('admin')) and created_by = (select auth.uid()));
create policy corp_papers_update on public.corp_papers for update to authenticated
  using ((select public.has_role('admin'))) with check ((select public.has_role('admin')));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('corp', 'corp', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
create policy corp_files_select on storage.objects for select to authenticated using (bucket_id = 'corp' and (select public.has_role('admin')));
create policy corp_files_insert on storage.objects for insert to authenticated with check (bucket_id = 'corp' and (select public.has_role('admin')));
