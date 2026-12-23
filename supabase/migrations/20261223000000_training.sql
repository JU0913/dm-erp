-- 교육관리: 교육 종류와 법정 시간, 직원별 교육 대상 구분, 교육 기록.
-- 기준(2026-12-23 확인)
--   안전보건교육 시간: 산업안전보건법 시행규칙 별표 4(2025-05-30 개정)
--   성희롱 예방교육: 남녀고용평등법 제13조, 시행령 제3조(연 1회). 2026-11-27부터 법인 대표자도 대상
--   장애인 인식개선교육: 장애인고용촉진법 시행령 제5조의2(연 1회 1시간, 50인 미만은 자료 배포 가능)
--   퇴직연금: 근로자퇴직급여 보장법 제32조(매년 1회) / 개인정보: 개인정보 보호법 제28조(정기)
create table public.training_courses (
  id uuid primary key default gen_random_uuid(),
  code text not null unique check (code ~ '^[a-z_]{1,30}$'),
  name text not null check (char_length(name) between 1 and 50),
  section text not null check (section in ('정기교육', '법정의무교육', '신규교육', '특별교육')),
  -- half 반기마다 · year 해마다 · anniversary 관리감독자 지정일부터 1년마다 · hire 입사할 때 · event 필요할 때
  cycle text not null check (cycle in ('half', 'year', 'anniversary', 'hire', 'event')),
  audience text not null check (audience in ('worker', 'supervisor', 'all', 'privacy', 'pension', 'hire', 'any')),
  -- 채워야 하는 시간. 0이면 시간 기준 없이 한 번 받으면 된다.
  field_minutes int not null default 0 check (field_minutes between 0 and 6000),
  office_minutes int not null default 0 check (office_minutes between 0 and 6000),
  allow_handout boolean not null default false,
  monthly boolean not null default false,
  plan_month int check (plan_month between 1 and 12),
  risk text not null default '높음' check (risk in ('높음', '보통', '낮음')),
  law text not null default '' check (char_length(law) <= 200),
  guide text not null default '' check (char_length(guide) <= 500),
  is_active boolean not null default true,
  sort int not null default 0,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- 직원별 구분. 행이 없으면 화면에서 '현장직, 모든 교육 대상'으로 보수적으로 센다.
create table public.training_targets (
  id uuid primary key references public.employees (id),
  work_kind text not null check (work_kind in ('현장직', '사무직', '대표')),
  supervisor_on date,
  privacy boolean not null default false,
  pension boolean not null default false,
  exempt boolean not null default false,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  site_id uuid references public.sites (id),
  course_id uuid not null references public.training_courses (id),
  status text not null check (status in ('planned', 'done')),
  held_on date not null check (held_on >= '2020-01-01'),
  starts_at time,
  ends_at time,
  -- 쉬는 시간을 뺀 교육 시간. 여러 날이면 날짜마다 따로 적는다.
  minutes int not null check (minutes between 0 and 600),
  method text not null check (method in ('집합교육', '온라인', '외부 위탁', '자료 배포')),
  place text not null default '' check (char_length(place) <= 100),
  instructor text not null default '' check (char_length(instructor) <= 100),
  content text not null default '' check (char_length(content) <= 2000),
  materials text not null default '' check (char_length(materials) <= 500),
  note text not null default '' check (char_length(note) <= 500),
  -- [{ "id": 직원 id, "name": 그때의 이름, "minutes": 받은 시간 }]
  attendees jsonb not null default '[]' check (jsonb_typeof(attendees) = 'array'),
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint training_sessions_hours_valid check ((starts_at is null) = (ends_at is null) and ends_at > starts_at
    and minutes <= extract(epoch from ends_at - starts_at) / 60),
  constraint training_sessions_handout_valid check ((method = '자료 배포') = (minutes = 0))
);
create index training_sessions_held_idx on public.training_sessions (held_on) where deleted_at is null;

do $$
declare t text;
begin
  foreach t in array array['training_courses', 'training_targets', 'training_sessions'] loop
    execute format('create trigger %I before update on public.%I for each row execute function public.set_updated_at()', t || '_updated_at', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.write_audit_log()', t || '_audit', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using ((select public.has_role(''admin'')))', t || '_select', t);
    execute format('create policy %I on public.%I for update to authenticated using ((select public.has_role(''admin''))) with check ((select public.has_role(''admin'')))', t || '_update', t);
  end loop;
  foreach t in array array['training_targets', 'training_sessions'] loop
    execute format('grant insert on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for insert to authenticated with check ((select public.has_role(''admin'')) and created_by = (select auth.uid()))', t || '_insert', t);
  end loop;
end;
$$;
grant update (field_minutes, office_minutes, plan_month, is_active) on public.training_courses to authenticated;
grant update (work_kind, supervisor_on, privacy, pension, exempt) on public.training_targets to authenticated;
grant update (course_id, status, held_on, starts_at, ends_at, minutes, method, place, instructor, content, materials, note, attendees, deleted_at) on public.training_sessions to authenticated;

insert into public.training_courses (code, name, section, cycle, audience, field_minutes, office_minutes, allow_handout, monthly, plan_month, risk, law, guide, sort) values
  ('safety', '근로자 정기 안전보건교육', '정기교육', 'half', 'worker', 720, 360, false, true, null, '높음', '산업안전보건법 제29조 제1항, 시행규칙 별표 4',
   '반기마다 현장직 12시간, 사무직 6시간을 채웁니다. 매달 현장직 2시간, 사무직 1시간씩 하면 맞습니다. 관리감독자는 따로 연 16시간 교육을 받습니다.', 10),
  ('supervisor', '관리감독자 정기 안전보건교육', '정기교육', 'anniversary', 'supervisor', 960, 960, false, false, null, '높음', '산업안전보건법 제29조, 시행규칙 별표 4',
   '해마다 16시간입니다. 고용노동부 안내서(2024)는 해마다를 지정된 날부터 만 1년으로 봅니다. 여러 날이면 날짜마다 따로 기록하세요.', 20),
  ('harassment', '직장 내 성희롱 예방교육', '법정의무교육', 'year', 'all', 0, 0, false, false, 6, '높음', '남녀고용평등법 제13조, 시행령 제3조',
   '해마다 1회 이상, 대표를 포함한 전원이 받습니다. 법에 정해진 시간은 없고 고용노동부 진행 예시는 60분입니다. 자료를 나눠 주기만 해서는 인정되지 않습니다.', 30),
  ('disability', '직장 내 장애인 인식개선교육', '법정의무교육', 'year', 'all', 60, 60, true, false, 6, '높음', '장애인고용촉진 및 직업재활법 제5조의2, 시행령 제5조의2',
   '해마다 1회, 1시간 이상 전원이 받습니다. 50인 미만 회사는 고용노동부가 보급한 자료를 나눠 주거나 게시해도 됩니다. 증빙은 3년 보관합니다.', 40),
  ('pension', '퇴직연금 가입자교육', '법정의무교육', 'year', 'pension', 0, 0, true, false, 6, '높음', '근로자퇴직급여 보장법 제32조',
   '퇴직연금 가입자에게 해마다 1회 이상 합니다. 연금을 맡긴 은행 등에 위탁할 수 있습니다. 자료를 나눠 줬다면 받은 사람의 확인을 남기세요.', 50),
  ('privacy', '개인정보 보호교육', '법정의무교육', 'year', 'privacy', 0, 0, false, false, 6, '보통', '개인정보 보호법 제28조 제2항',
   '고객이나 직원의 개인정보를 다루는 사람이 정기적으로 받습니다. 법에 정해진 시간은 없습니다.', 60),
  ('bullying', '직장 내 괴롭힘 예방교육', '법정의무교육', 'year', 'all', 0, 0, false, false, 6, '낮음', '',
   '법정 의무는 아니고 권장 교육입니다. 하지 않으려면 교육 대상·기준에서 끄세요.', 70),
  ('hire', '채용 시 안전보건교육', '신규교육', 'hire', 'hire', 480, 480, false, false, null, '높음', '산업안전보건법 제29조 제2항, 시행규칙 별표 4',
   '새 직원에게 일을 시키기 전에 8시간입니다. 계약기간이 1주 이하면 1시간, 1개월 이하면 4시간입니다.', 80),
  ('task_change', '작업내용 변경 시 교육', '특별교육', 'event', 'any', 120, 120, false, false, null, '높음', '산업안전보건법 제29조 제2항, 시행규칙 별표 4',
   '하던 작업을 바꿀 때, 바꾸기 전에 2시간 이상입니다. 일용직과 1주 이하 계약직은 1시간입니다.', 90),
  ('special', '특별안전보건교육', '특별교육', 'event', 'any', 960, 960, false, false, null, '높음', '산업안전보건법 제29조 제3항, 시행규칙 별표 4·5',
   '별표 5에 적힌 위험 작업을 맡길 때 16시간 이상입니다. 시작 전에 4시간, 나머지는 3개월 안에 나눠서 할 수 있습니다. 짧거나 가끔 하는 작업은 2시간입니다.', 100),
  ('msds', '물질안전보건자료(MSDS) 교육', '특별교육', 'event', 'any', 0, 0, false, false, null, '높음', '산업안전보건법 제114조 제3항',
   '도료나 시너 같은 화학물질을 다루는 작업에 배치할 때, 새 물질이 들어올 때 합니다.', 110);

-- ── 교육일지 양식(1쪽 일지, 2쪽 참석자 서명부) ───────────────
with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('training_log', '교육일지·참석자 서명부', '교육', '교육', true, 30) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'course', '{legal_name}',
$json$[
 {"key": "course", "label": "교육명", "type": "text", "required": true, "max": 100},
 {"key": "section", "label": "교육 구분", "type": "text", "max": 50},
 {"key": "held", "label": "교육 일시", "type": "text", "required": true, "max": 100},
 {"key": "place", "label": "장소", "type": "text", "max": 100},
 {"key": "method", "label": "교육 방법", "type": "text", "max": 50},
 {"key": "instructor", "label": "강사(성명·직위)", "type": "text", "max": 100},
 {"key": "count", "label": "인원", "type": "text", "max": 100},
 {"key": "absent", "label": "미참석자", "type": "textarea", "max": 1000},
 {"key": "content", "label": "교육 내용", "type": "textarea", "required": true, "max": 2000},
 {"key": "materials", "label": "사용 자료", "type": "textarea", "max": 500},
 {"key": "note", "label": "특이사항", "type": "textarea", "max": 500},
 {"key": "statement", "label": "서명부 문구", "type": "textarea", "required": true, "max": 300},
 {"key": "people", "label": "참석자", "type": "rows", "required": true, "columns": [
  {"key": "name", "label": "성명", "type": "text", "required": true, "max": 50},
  {"key": "team", "label": "소속·직위", "type": "text", "max": 100},
  {"key": "minutes", "label": "교육 시간", "type": "text", "max": 20}
 ]}
]$json$,
$html$<div class="notice"><h1>교 육 일 지</h1><p class="law">{{company.legal_name}} {{site.name}} · {{doc.no}}</p>
<table class="info">
<tr><th>교육명</th><td>{{input.course}}</td><th>교육 구분</th><td>{{input.section}}</td></tr>
<tr><th>교육 일시</th><td colspan="3">{{input.held}}</td></tr>
<tr><th>장소</th><td>{{input.place}}</td><th>교육 방법</th><td>{{input.method}}</td></tr>
<tr><th>강사</th><td>{{input.instructor}}</td><th>인원</th><td>{{input.count}}</td></tr>
<tr><th>미참석자</th><td colspan="3" class="pre">{{input.absent}}</td></tr>
<tr><th>사용 자료</th><td colspan="3" class="pre">{{input.materials}}</td></tr>
</table>
<h2>교육 내용</h2><p class="text box">{{input.content}}</p>
<h2>특이사항</h2><p class="text box">{{input.note}}</p>
<p>※ 교육 사진과 사용한 자료를 함께 보관합니다.</p>
<div class="sign"><p class="date">작성일: {{doc.issued_on | date}}</p>
<table class="signs"><tr><th>작 성 자</th><td></td><td>(서명)</td></tr><tr><th>대표이사</th><td>{{company.ceo_name}}</td><td>(서명)</td></tr></table></div></div>
<div class="notice next"><h1>교육 참석자 서명부</h1><p class="law">{{input.course}} · {{input.held}}</p>
<p>{{input.statement}}</p>
<table class="info days gap"><thead><tr><th>번호</th><th>성명</th><th>소속·직위</th><th>교육 시간</th><th>본인 서명</th></tr></thead><tbody>
{{#each input.people}}<tr class="tall"><td>{{row.index}}</td><td>{{row.name}}</td><td>{{row.team}}</td><td>{{row.minutes}}</td><td></td></tr>{{/each}}</tbody></table></div>$html$ from t;
