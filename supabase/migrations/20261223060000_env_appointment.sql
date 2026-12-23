-- 환경기술인 임명장. 법정 서식이 아닌 회사 보관용이다. 관청에 내는 임명 신고서와는 따로다.
with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('env_appointment', '환경기술인 임명장', '임명·선임', '임명', true, 28) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'name', '{legal_name,ceo_name}',
$json$[
 {"key": "name", "label": "임명받는 사람", "type": "employee", "required": true, "max": 50, "pool": "active", "fill": {"birth": "birth", "team": "team"}},
 {"key": "birth", "label": "생년월일", "type": "date"},
 {"key": "team", "label": "소속·직위", "type": "text", "max": 100},
 {"key": "field", "label": "담당 분야", "type": "text", "required": true, "max": 50, "hint": "예: 대기. 배출시설 신고증명서에서 대기·수질 중 무엇인지 확인하세요."},
 {"key": "qualification", "label": "자격·경력", "type": "text", "max": 200, "hint": "기사·기능사 자격이나 관련 경력. 없으면 비워 둡니다."},
 {"key": "appointed_on", "label": "임명일", "type": "date", "required": true, "hint": "실제로 임명한 날을 적습니다. 지난 날짜로 맞춰 적지 마세요."},
 {"key": "previous", "label": "전임자", "type": "text", "max": 100, "hint": "예: 홍길동 (2030년 1월 31일 퇴사). 없으면 비워 둡니다."},
 {"key": "duties", "label": "맡는 일", "type": "textarea", "required": true, "max": 1500, "default": "1. 배출시설과 방지시설의 관리 및 개선\n2. 배출시설과 방지시설 운영기록의 작성과 보존\n3. 오염물질 측정과 그 기록의 보존\n4. 시설에서 일하는 사람이 환경 법령을 지키도록 지도·감독\n5. 환경오염 방지를 위해 관할 관청이 지시하는 사항"}
]$json$,
$html$<h1>환 경 기 술 인 &nbsp; 임 명 장</h1>
<table class="info">
<tr><th>성명</th><td>{{input.name}}</td><th>생년월일</th><td>{{input.birth | date}}</td></tr>
<tr><th>소속·직위</th><td>{{input.team}}</td><th>담당 분야</th><td>{{input.field}}</td></tr>
<tr><th>사업장</th><td colspan="3">{{company.legal_name}} {{site.name}}</td></tr>
{{#if input.qualification}}<tr><th>자격·경력</th><td colspan="3">{{input.qualification}}</td></tr>{{/if}}
<tr><th>임명일</th><td colspan="3">{{input.appointed_on | date}}</td></tr>
{{#if input.previous}}<tr><th>전임자</th><td colspan="3">{{input.previous}}</td></tr>{{/if}}
</table>
<p class="sentence">위 사람을 {{input.appointed_on | date}}부터 우리 사업장의 환경기술인으로 임명합니다.</p>
<h2>맡는 일</h2>
<div class="text box">{{input.duties}}</div>
<div class="sign">
  <p class="date">{{doc.issued_on | date}}</p>
  <p class="company">{{company.legal_name}}</p>
  <p class="ceo">대표이사 &nbsp; {{company.ceo_name}} &nbsp; {{seal}}</p>
</div>
<p class="sentence">위 임명을 받아들이고 맡은 일을 성실히 하겠습니다.</p>
<p class="r">임명받은 사람 &nbsp; {{input.name}} &nbsp; (서명)</p>
<p class="docno">{{doc.no}}</p>$html$ from t;
