-- 환경기술인 교육(첫 교육 1년 안, 그 뒤 3년마다)과 연간 교육계획서 양식.
-- 근거(2026-12-23 확인): 대기환경보전법 제77조, 시행규칙 제125조. 신규교육은 임명된 날부터 1년 이내, 보수교육은 신규교육을 받은 날 기준 3년마다.
alter table public.training_courses drop constraint training_courses_cycle_check, drop constraint training_courses_audience_check;
alter table public.training_courses
  -- renew 임명 뒤 1년 안에 받고 3년마다 다시
  add constraint training_courses_cycle_check check (cycle in ('half', 'year', 'anniversary', 'hire', 'event', 'renew')),
  add constraint training_courses_audience_check check (audience in ('worker', 'supervisor', 'all', 'privacy', 'pension', 'hire', 'any', 'env'));
alter table public.training_targets add column env_on date;
grant update (env_on) on public.training_targets to authenticated;

insert into public.training_courses (code, name, section, cycle, audience, risk, law, guide, sort) values
  ('env', '환경기술인 교육', '법정의무교육', 'renew', 'env', '높음', '대기환경보전법 제77조, 시행규칙 제125조',
   '환경기술인으로 임명된 날부터 1년 안에 신규교육을, 그 뒤 3년마다 보수교육을 받습니다. 한국환경보전원 교육 홈페이지(www.kepaedu.or.kr)에서 일정을 보고 미리 신청합니다.', 75);

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('training_plan', '연간 교육계획서', '교육', '교육계획', true, 29) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'year', '{legal_name}',
$json$[
 {"key": "year", "label": "계획 연도", "type": "text", "required": true, "max": 10},
 {"key": "basis", "label": "교육 기준", "type": "textarea", "max": 1500},
 {"key": "plan", "label": "월별 계획", "type": "rows", "required": true, "columns": [
  {"key": "month", "label": "월", "type": "text", "required": true, "max": 10},
  {"key": "course", "label": "교육", "type": "text", "required": true, "max": 100},
  {"key": "detail", "label": "대상·시간", "type": "text", "max": 200},
  {"key": "day", "label": "예정일", "type": "text", "max": 50},
  {"key": "done", "label": "실시 확인", "type": "text", "max": 50}
 ]}
]$json$,
$html$<div class="notice"><h1>{{input.year}} 연간 교육계획서</h1><p class="law">{{company.legal_name}} {{site.name}} · {{doc.no}} · 작성일 {{doc.issued_on | date}}</p>
<table class="info days approve"><tr><th>담당자</th><th>대리</th><th>과장</th><th>사장</th></tr><tr class="tall"><td></td><td></td><td></td><td></td></tr></table>
<h2>1. 월별 계획</h2>
<table class="info days yearplan"><thead><tr><th>월</th><th>교육</th><th>대상·시간</th><th>예정일</th><th>실시 확인</th></tr></thead><tbody>
{{#each input.plan}}<tr><td>{{row.month}}</td><td class="left">{{row.course}}</td><td class="left">{{row.detail}}</td><td>{{row.day}}</td><td>{{row.done}}</td></tr>{{/each}}</tbody></table>
{{#if input.basis}}<h2>2. 교육 기준</h2><p class="text small">{{input.basis}}</p>{{/if}}
<p>※ 교육할 때마다 교육일지와 참석자 서명부를 남기고, 빠진 사람은 기한 안에 보충교육을 합니다.</p></div>$html$ from t;
