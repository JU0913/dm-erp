-- 1주차 4단계: 양식, 문서 작성·발행·개정·폐기, 문서번호, PDF 보관
-- 근거: docs/PLAN.md §3.3, §4, §5

create table public.document_templates (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  category text not null,
  number_prefix text not null unique,
  admin_only boolean not null default false,
  is_active boolean not null default true,
  sort integer not null default 100,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 발행한 양식은 고치지 않는다. 바꾸려면 새 version을 추가한다.
create table public.template_versions (
  id uuid primary key default gen_random_uuid(),
  template_id uuid not null references public.document_templates (id),
  version integer not null check (version > 0),
  title_field text not null,
  required_company text[] not null default '{}',
  fields_schema jsonb not null,
  body_html text not null,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  unique (template_id, version)
);

create table public.doc_number_counters (
  template_id uuid not null references public.document_templates (id),
  year integer not null,
  last_seq integer not null,
  primary key (template_id, year)
);

create table public.documents (
  id uuid primary key default gen_random_uuid(),
  site_id uuid not null references public.sites (id),
  template_version_id uuid not null references public.template_versions (id),
  title text not null check (char_length(title) between 1 and 250),
  issued_on date not null,
  input jsonb not null default '{}' check (pg_column_size(input) < 200000),
  status text not null default 'draft' check (status in ('draft', 'issued', 'superseded', 'void')),
  doc_no text unique,
  snapshot jsonb,
  issued_at timestamptz,
  issued_by uuid,
  void_reason text,
  revision_of_id uuid references public.documents (id),
  revision_no integer not null default 0,
  pdf_file_id uuid references public.files (id),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint documents_issued_check check ((status = 'draft') = (doc_no is null) and (status = 'draft') = (snapshot is null))
);
create index documents_created_idx on public.documents (created_at desc);
create index documents_template_version_idx on public.documents (template_version_id);
create index documents_revision_of_idx on public.documents (revision_of_id);

-- 관리자 전용 양식의 문서인지. RLS에서 쓰므로 security definer.
create function public.is_admin_only_version(version_id uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce((
    select t.admin_only from public.template_versions v
    join public.document_templates t on t.id = v.template_id where v.id = version_id
  ), true);
$$;

create function public.protect_issued_document()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.status <> 'draft' and (
    (new.template_version_id, new.site_id, new.title, new.issued_on, new.input, new.doc_no, new.snapshot,
     new.issued_at, new.issued_by, new.revision_of_id, new.revision_no, new.deleted_at)
    is distinct from
    (old.template_version_id, old.site_id, old.title, old.issued_on, old.input, old.doc_no, old.snapshot,
     old.issued_at, old.issued_by, old.revision_of_id, old.revision_no, old.deleted_at)
    or (old.pdf_file_id is not null and new.pdf_file_id is distinct from old.pdf_file_id)
    or new.status = 'draft'
  ) then
    raise exception 'document_locked' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

create function public.block_change()
returns trigger language plpgsql set search_path = ''
as $$
begin
  raise exception 'immutable' using errcode = 'P0001';
end;
$$;

create trigger documents_protect before update on public.documents
  for each row execute function public.protect_issued_document();
create trigger documents_updated_at before update on public.documents
  for each row execute function public.set_updated_at();
create trigger documents_audit after insert or update or delete on public.documents
  for each row execute function public.write_audit_log();
create trigger template_versions_immutable before update or delete on public.template_versions
  for each row execute function public.block_change();
create trigger document_templates_updated_at before update on public.document_templates
  for each row execute function public.set_updated_at();
create trigger document_templates_audit after insert or update or delete on public.document_templates
  for each row execute function public.write_audit_log();

-- 발행: 회사정보 고정, 번호 부여, 상태 변경을 한 트랜잭션에서 처리한다. 하나라도 실패하면 번호도 쓰이지 않는다.
create function public.issue_document(doc_id uuid)
returns text language plpgsql security definer set search_path = ''
as $$
declare
  doc public.documents;
  parent public.documents;
  ver public.template_versions;
  tpl public.document_templates;
  company jsonb;
  brand jsonb;
  site jsonb;
  field jsonb;
  item text;
  seq integer;
  new_no text;
  new_rev integer := 0;
begin
  if not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into doc from public.documents where id = doc_id and deleted_at is null for update;
  if not found or doc.status <> 'draft' then
    raise exception 'not_draft' using errcode = 'P0001';
  end if;
  select * into ver from public.template_versions where id = doc.template_version_id;
  select * into tpl from public.document_templates where id = ver.template_id;

  select to_jsonb(c) - array['created_by', 'created_at', 'updated_at', 'deleted_at', 'site_id'] into company
  from public.company_profiles c
  where c.deleted_at is null and c.effective_from <= doc.issued_on
  order by c.effective_from desc limit 1;
  foreach item in array ver.required_company loop
    if coalesce(company ->> item, '') = '' then
      raise exception 'missing_company' using errcode = 'P0001', detail = item;
    end if;
  end loop;

  for field in select * from jsonb_array_elements(ver.fields_schema) loop
    if (field ->> 'required')::boolean
       and coalesce(nullif(doc.input ->> (field ->> 'key'), '[]'), '') = '' then
      raise exception 'missing_input' using errcode = 'P0001', detail = field ->> 'label';
    end if;
  end loop;

  select jsonb_build_object('logo_file_id', b.logo_file_id, 'seal_file_id', b.seal_file_id, 'primary_color', b.primary_color) into brand
  from public.brand_assets b
  where b.deleted_at is null and b.effective_from <= doc.issued_on
  order by b.effective_from desc limit 1;
  select jsonb_build_object('id', s.id, 'name', s.name, 'address', s.address, 'address_detail', s.address_detail, 'phone', s.phone) into site
  from public.sites s where s.id = doc.site_id;

  if doc.revision_of_id is not null then
    select * into parent from public.documents where id = doc.revision_of_id for update;
    if parent.status <> 'issued' then
      raise exception 'parent_not_issued' using errcode = 'P0001';
    end if;
    new_rev := parent.revision_no + 1;
    new_no := regexp_replace(parent.doc_no, '-R\d+$', '') || '-R' || new_rev;
    update public.documents set status = 'superseded' where id = parent.id;
  else
    -- 같은 양식·연도의 카운터 행을 잠그므로 동시에 발행해도 번호가 겹치지 않는다.
    insert into public.doc_number_counters as c (template_id, year, last_seq)
    values (tpl.id, extract(year from doc.issued_on)::integer, 1)
    on conflict (template_id, year) do update set last_seq = c.last_seq + 1
    returning last_seq into seq;
    new_no := format('%s-%s-%s', tpl.number_prefix, extract(year from doc.issued_on)::integer, lpad(seq::text, greatest(4, length(seq::text)), '0'));
  end if;

  update public.documents set
    status = 'issued', doc_no = new_no, revision_no = new_rev, issued_at = now(), issued_by = auth.uid(),
    snapshot = jsonb_build_object(
      'company', company, 'brand', coalesce(brand, '{}'::jsonb), 'site', site, 'input', doc.input,
      'template', jsonb_build_object('key', tpl.key, 'name', tpl.name, 'version', ver.version),
      'issued_on', doc.issued_on, 'doc_no', new_no)
  where id = doc_id;
  return new_no;
end;
$$;

create function public.void_document(doc_id uuid, reason text)
returns void language plpgsql security definer set search_path = ''
as $$
begin
  if not public.has_role('admin') then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if coalesce(trim(reason), '') = '' then
    raise exception 'reason_required' using errcode = 'P0001';
  end if;
  update public.documents set status = 'void', void_reason = left(trim(reason), 500) where id = doc_id and status = 'issued';
  if not found then
    raise exception 'not_issued' using errcode = 'P0001';
  end if;
end;
$$;

-- ── RLS ─────────────────────────────────────────────────────
alter table public.document_templates enable row level security;
alter table public.template_versions enable row level security;
alter table public.doc_number_counters enable row level security;
alter table public.documents enable row level security;
revoke all on public.document_templates, public.template_versions, public.doc_number_counters, public.documents from anon, authenticated;

create policy document_templates_select on public.document_templates for select to authenticated
  using ((select public.has_role('admin')) or (not admin_only and (select public.has_role('manager', 'staff'))));
create policy template_versions_select on public.template_versions for select to authenticated
  using (exists (select 1 from public.document_templates t where t.id = template_id));

-- 문서는 관리자와 작성자만 본다. 관리자 전용 양식은 작성자였더라도 관리자만 본다.
-- 부서담당의 부서 범위 조회는 부서·직원 표를 만들 때 추가한다.
create policy documents_select on public.documents for select to authenticated
  using ((select public.has_role('admin'))
    or (created_by = (select auth.uid()) and (select public.has_role('manager', 'staff')) and not public.is_admin_only_version(template_version_id)));
create policy documents_insert on public.documents for insert to authenticated
  with check (created_by = (select auth.uid()) and status = 'draft' and (
    (select public.has_role('admin'))
    or ((select public.has_role('manager', 'staff')) and revision_of_id is null and not public.is_admin_only_version(template_version_id))));
create policy documents_update on public.documents for update to authenticated
  using ((select public.has_role('admin'))
    or (status = 'draft' and created_by = (select auth.uid()) and (select public.has_role('manager', 'staff')) and not public.is_admin_only_version(template_version_id)))
  with check ((select public.has_role('admin')) or (status = 'draft' and pdf_file_id is null));

grant select on public.document_templates, public.template_versions, public.documents to authenticated;
grant insert (site_id, template_version_id, title, issued_on, input, revision_of_id) on public.documents to authenticated;
-- 상태·번호·snapshot은 열어 두지 않는다. issue_document, void_document로만 바뀐다.
grant update (site_id, title, issued_on, input, pdf_file_id, deleted_at) on public.documents to authenticated;

revoke execute on function public.is_admin_only_version(uuid), public.protect_issued_document(), public.block_change(),
  public.issue_document(uuid), public.void_document(uuid, text) from public, anon, authenticated;
grant execute on function public.is_admin_only_version(uuid), public.issue_document(uuid), public.void_document(uuid, text) to authenticated;

-- ── PDF 보관 ────────────────────────────────────────────────
-- 경로는 {문서 id}/{파일}.pdf. 문서를 볼 수 있는 사람만 PDF를 볼 수 있다(documents의 RLS를 그대로 따른다).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documents', 'documents', false, 20971520, array['application/pdf']);
create policy document_files_select on storage.objects for select to authenticated
  using (bucket_id = 'documents' and exists (
    select 1 from public.documents d where d.id::text = (storage.foldername(name))[1]));
create policy document_files_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'documents' and (select public.has_role('admin')));
