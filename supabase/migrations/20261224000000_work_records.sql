-- 모든 메뉴가 함께 쓰는 관리대장. 메뉴마다 다른 칸은 data(JSON)에 두고, 칸의 뜻과 검사는 src/config/registers.ts에 있다.
-- 민감 영역 메뉴는 지정받은 관리자만 본다. 어떤 메뉴가 민감한지는 이 함수 한 곳에서 정한다.
create function public.work_area(menu text)
returns public.sensitive_area language sql immutable set search_path = ''
as $$
  select case menu when 'health-checks' then 'health_check'::public.sensitive_area when 'disputes' then 'litigation'::public.sensitive_area
    when 'director-money' then 'payroll'::public.sensitive_area end;
$$;
create function public.can_see_work(menu text)
returns boolean language sql stable set search_path = ''
as $$
  select (select public.has_role('admin')) and (public.work_area(menu) is null or public.has_grant(public.work_area(menu)));
$$;
revoke all on function public.work_area(text), public.can_see_work(text) from public, anon;
grant execute on function public.work_area(text), public.can_see_work(text) to authenticated;

create table public.work_records (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  menu text not null check (menu ~ '^[a-z][a-z-]{1,40}$'),
  title text not null check (char_length(title) between 1 and 200),
  -- 업무는 예정·진행 중·보류·완료, 대장은 사용 중·종료
  status text not null default '예정' check (status in ('예정', '진행 중', '보류', '완료', '사용 중', '종료')),
  risk text not null default '보통' check (risk in ('높음', '보통', '낮음')),
  due_on date,
  owner_id uuid references public.employees (id),
  -- 같은 설비와 위험요인을 여러 번 적지 않도록 원래 기록을 가리킨다.
  equipment_id uuid references public.work_records (id),
  source_id uuid references public.work_records (id),
  data jsonb not null default '{}' check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 20000),
  note text not null default '' check (char_length(note) <= 2000),
  paper text not null default '필요 없음' check (paper in ('필요 없음', '받을 예정', '받음')),
  paper_place text not null default '' check (char_length(paper_place) <= 200),
  done_on date,
  evidence text check (evidence in ('종이 서류', '첨부 파일', '직접 확인')),
  evidence_note text not null default '' check (char_length(evidence_note) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  -- 확인한 근거 없이 완료로 바꿀 수 없다.
  constraint work_records_done_check check ((status = '완료') = (done_on is not null and evidence is not null)),
  constraint work_records_place_check check (paper <> '받음' or paper_place <> '')
);
create index work_records_menu_idx on public.work_records (menu, due_on) where deleted_at is null;
create index work_records_equipment_idx on public.work_records (equipment_id) where deleted_at is null;
create index work_records_source_idx on public.work_records (source_id) where deleted_at is null;
create trigger work_records_updated_at before update on public.work_records for each row execute function public.set_updated_at();
create trigger work_records_audit after insert or update or delete on public.work_records for each row execute function public.write_audit_log();

create table public.work_files (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  record_id uuid not null references public.work_records (id),
  file_id uuid not null references public.files (id),
  name text not null check (char_length(name) between 1 and 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create index work_files_record_idx on public.work_files (record_id) where deleted_at is null;
create trigger work_files_updated_at before update on public.work_files for each row execute function public.set_updated_at();
create trigger work_files_audit after insert or update or delete on public.work_files for each row execute function public.write_audit_log();

alter table public.work_records enable row level security;
alter table public.work_files enable row level security;
revoke all on public.work_records, public.work_files from anon, authenticated;
grant select, insert on public.work_records, public.work_files to authenticated;
grant update (title, status, risk, due_on, owner_id, equipment_id, source_id, data, note, paper, paper_place, done_on, evidence, evidence_note, deleted_at) on public.work_records to authenticated;
grant update (deleted_at) on public.work_files to authenticated;
create policy work_records_select on public.work_records for select to authenticated using (public.can_see_work(menu));
create policy work_records_insert on public.work_records for insert to authenticated with check (public.can_see_work(menu) and created_by = (select auth.uid()));
create policy work_records_update on public.work_records for update to authenticated using (public.can_see_work(menu)) with check (public.can_see_work(menu));
-- 첨부는 그 기록을 볼 수 있는 사람만 본다(work_records의 RLS가 그대로 적용된다).
create policy work_files_select on public.work_files for select to authenticated using (exists (select 1 from public.work_records r where r.id = record_id));
create policy work_files_insert on public.work_files for insert to authenticated
  with check (created_by = (select auth.uid()) and exists (select 1 from public.work_records r where r.id = record_id));
create policy work_files_update on public.work_files for update to authenticated
  using (exists (select 1 from public.work_records r where r.id = record_id)) with check (exists (select 1 from public.work_records r where r.id = record_id));

drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.has_role('admin'))
    and (table_name not in ('employee_payroll', 'employee_pay') or (select public.has_grant('payroll')))
    and (table_name <> 'employee_papers' or (select public.has_grant('labor_contract')))
    and (table_name <> 'accidents' or (select public.has_grant('accident')))
    and (table_name <> 'work_records' or public.can_see_work(coalesce(after ->> 'menu', before ->> 'menu')))
    and (table_name <> 'work_files' or exists (select 1 from public.work_records r where r.id::text = coalesce(after ->> 'record_id', before ->> 'record_id'))));

-- 완료하면서 다음 기한을 적으면 되풀이되는 내용(next_data)만 가지고 다음 업무를 만든다. 둘은 함께 저장되거나 함께 취소된다.
create function public.finish_work(target uuid, finished date, basis text, basis_note text, place text, next_due date, next_data jsonb)
returns uuid language plpgsql security invoker set search_path = ''
as $$
declare made uuid;
begin
  update public.work_records set status = '완료', done_on = finished, evidence = basis, evidence_note = coalesce(basis_note, ''),
    paper = case when basis = '종이 서류' then '받음' else paper end, paper_place = case when basis = '종이 서류' then place else paper_place end
  where id = target and deleted_at is null and status in ('예정', '진행 중', '보류');
  if not found then raise exception 'work_not_open' using errcode = 'P0001'; end if;
  if next_due is not null then
    insert into public.work_records (site_id, menu, title, risk, due_on, owner_id, equipment_id, source_id, data)
    select site_id, menu, title, risk, next_due, owner_id, equipment_id, null, coalesce(next_data, '{}') from public.work_records where id = target
    returning id into made;
  end if;
  return made;
end;
$$;
revoke execute on function public.finish_work(uuid, date, text, text, text, date, jsonb) from public, anon;
grant execute on function public.finish_work(uuid, date, text, text, text, date, jsonb) to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('work', 'work', false, 20971520, array['application/pdf', 'image/png', 'image/jpeg', 'image/webp']);
create policy work_storage_select on storage.objects for select to authenticated using (bucket_id = 'work' and public.can_see_work((storage.foldername(name))[1]));
create policy work_storage_insert on storage.objects for insert to authenticated with check (bucket_id = 'work' and public.can_see_work((storage.foldername(name))[1]));
