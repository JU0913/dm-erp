-- 근골격계 유해요인조사와 구글드라이브 바로가기
-- 조사의 기한과 완료는 관리대장(work_records, menu='musculoskeletal')이 맡고, 보고서 내용은 여기에 둔다.
create table public.msk_surveys (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  record_id uuid not null references public.work_records (id),
  -- 작업, 사진 표시, 점수, 개선의견. 칸의 뜻과 검사는 src/lib/msk.ts에 있다.
  content jsonb not null check (jsonb_typeof(content) = 'object' and octet_length(content::text) < 1500000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index msk_surveys_record_key on public.msk_surveys (record_id) where deleted_at is null;

-- 직원이 종이에 적은 증상조사표에서 통계에 쓰는 답만 옮긴다. 건강정보라 'health_check'를 지정받은 관리자만 본다.
create table public.msk_answers (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  survey_id uuid not null references public.msk_surveys (id),
  person text not null check (char_length(person) between 1 and 60),
  dept text not null default '' check (char_length(dept) <= 50),
  answers jsonb not null check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) < 5000),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index msk_answers_person_key on public.msk_answers (survey_id, person) where deleted_at is null;

-- 작업 사진과 교육 사진. survey_id가 없는 것은 모든 조사가 함께 쓰는 양식 그림이다.
create table public.msk_files (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  survey_id uuid references public.msk_surveys (id),
  slot text not null check (slot in ('photo', 'reba', 'tasks')),
  file_id uuid not null references public.files (id),
  name text not null check (char_length(name) between 1 and 200),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint msk_files_place_check check ((slot = 'photo') = (survey_id is not null))
);
create index msk_files_survey_idx on public.msk_files (survey_id) where deleted_at is null;

-- 개인정보가 든 서류는 ERP에 넣지 않고 구글드라이브의 파일로 바로 간다. 누가 열 수 있는지는 드라이브의 공유 설정이 정한다.
create table public.drive_links (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  spot text not null check (spot in ('contract', 'roster', 'pay', 'leave', 'people', 'other')),
  name text not null check (char_length(name) between 1 and 100),
  url text not null check (url ~ '^https://(drive|docs)\.google\.com/[^\s]+$' and char_length(url) <= 500),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);
create unique index drive_links_url_key on public.drive_links (url) where deleted_at is null;

do $$
declare
  t text;
  rule text;
begin
  foreach t in array array['msk_surveys', 'msk_answers', 'msk_files', 'drive_links'] loop
    rule := '(select public.has_role(''admin''))' || case when t = 'msk_answers' then ' and (select public.has_grant(''health_check''))' else '' end;
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t || '_audit', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (%s)', t || '_select', t, rule);
    execute format('create policy %I on public.%I for insert to authenticated with check (%s and created_by = (select auth.uid()))', t || '_insert', t, rule);
    execute format('create policy %I on public.%I for update to authenticated using (%s) with check (%s)', t || '_update', t, rule, rule);
  end loop;
end;
$$;
grant update (content, deleted_at) on public.msk_surveys to authenticated;
grant update (dept, answers, deleted_at) on public.msk_answers to authenticated;
grant update (deleted_at) on public.msk_files to authenticated;
grant update (spot, name, url, deleted_at) on public.drive_links to authenticated;

-- 증상 답은 변경 기록에서도 지정받은 사람만 본다.
drop policy audit_logs_select on public.audit_logs;
create policy audit_logs_select on public.audit_logs for select to authenticated
  using ((select public.has_role('admin'))
    and (table_name not in ('employee_payroll', 'employee_pay') or (select public.has_grant('payroll')))
    and (table_name <> 'employee_papers' or (select public.has_grant('labor_contract')))
    and (table_name <> 'accidents' or (select public.has_grant('accident')))
    and (table_name <> 'msk_answers' or (select public.has_grant('health_check')))
    and (table_name <> 'work_records' or public.can_see_work(coalesce(after ->> 'menu', before ->> 'menu')))
    and (table_name <> 'work_files' or exists (select 1 from public.work_records r where r.id::text = coalesce(after ->> 'record_id', before ->> 'record_id'))));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('msk', 'msk', false, 10485760, array['image/png', 'image/jpeg']);
create policy msk_storage_select on storage.objects for select to authenticated using (bucket_id = 'msk' and (select public.has_role('admin')));
create policy msk_storage_insert on storage.objects for insert to authenticated with check (bucket_id = 'msk' and (select public.has_role('admin')));

-- 마지막 조사(2026-12-24 사용자가 알려줌)와 3년 뒤의 정기조사(산업안전보건기준에 관한 규칙 제657조 제1항)
insert into public.work_records (menu, title, status, risk, due_on, data, done_on, evidence, evidence_note, note, created_by) values
  ('musculoskeletal', '근골격계 유해요인조사', '완료', '높음', '2024-05-24', '{"check": "msk", "cycle": 36, "on": "2024-05-24"}', '2024-05-24', '직접 확인', '회사에서 알려준 마지막 조사일', '', null),
  ('musculoskeletal', '근골격계 유해요인조사', '예정', '높음', '2027-05-24', '{"check": "msk", "cycle": 36}', null, null, '', '2026년 5월에 사업장을 옮겼으니, 신설 사업장(1년 안)이나 작업환경 변경(1개월 안)에 해당하는지 관할 고용노동지청에 확인하세요.', null);
