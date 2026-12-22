-- 양식 1판. 고칠 때는 이 파일을 바꾸지 말고, 새 마이그레이션에서 template_versions에 다음 version을 추가한다.
-- 자리표시자 문법은 src/lib/doc-engine/render.ts 참고.

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('official_letter', '공문', '대외 문서', '공문', false, 1) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'subject', '{legal_name,ceo_name,hq_address,phone}',
$json$[
 {
  "key": "recipient",
  "label": "수신",
  "type": "text",
  "required": true,
  "max": 100,
  "hint": "예: 서초구청장"
 },
 {
  "key": "reference",
  "label": "참조",
  "type": "text",
  "max": 100
 },
 {
  "key": "subject",
  "label": "제목",
  "type": "text",
  "required": true,
  "max": 150
 },
 {
  "key": "body",
  "label": "본문",
  "type": "textarea",
  "required": true,
  "max": 5000
 },
 {
  "key": "attachments",
  "label": "붙임",
  "type": "textarea",
  "max": 1000
 }
]$json$,
$html$<header class="letterhead">{{logo}}<div><strong>{{company.legal_name}}</strong><br>{{company.hq_address}}<br>전화 {{company.phone}}{{#if company.fax}} · 팩스 {{company.fax}}{{/if}}{{#if company.email}} · {{company.email}}{{/if}}</div></header>
<table class="meta">
<tr><th>문서번호</th><td>{{doc.no}}</td></tr>
<tr><th>시행일자</th><td>{{doc.issued_on | date}}</td></tr>
<tr><th>수 &nbsp; 신</th><td>{{input.recipient}}</td></tr>
{{#if input.reference}}<tr><th>참 &nbsp; 조</th><td>{{input.reference}}</td></tr>{{/if}}
<tr><th>제 &nbsp; 목</th><td><strong>{{input.subject}}</strong></td></tr>
</table>
<div class="text">{{input.body}}</div>
{{#if input.attachments}}<div class="attach"><strong>붙임</strong><div class="text small">{{input.attachments}}</div></div>{{/if}}
<div class="sign"><p class="company">{{company.legal_name}}</p><p class="ceo">대표이사 &nbsp; {{company.ceo_name}} &nbsp; {{seal}}</p></div>
<footer>담당 사업장: {{site.name}} · {{site.address}} {{site.address_detail}}{{#if site.phone}} · {{site.phone}}{{/if}}</footer>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('employment_cert', '재직증명서', '증명서', '재직', false, 2) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'name', '{legal_name,ceo_name,hq_address,phone,biz_type,biz_item}',
$json$[
 {
  "key": "name",
  "label": "성명",
  "type": "text",
  "required": true,
  "max": 50
 },
 {
  "key": "birth",
  "label": "생년월일",
  "type": "date"
 },
 {
  "key": "address",
  "label": "주소",
  "type": "text",
  "max": 200
 },
 {
  "key": "hired_on",
  "label": "취업일(입사일)",
  "type": "date",
  "required": true
 },
 {
  "key": "department",
  "label": "근무부서",
  "type": "text",
  "max": 50
 },
 {
  "key": "duty",
  "label": "담당업무",
  "type": "text",
  "max": 100
 },
 {
  "key": "purpose",
  "label": "용도",
  "type": "text",
  "required": true,
  "max": 100,
  "hint": "예: 은행 제출용"
 }
]$json$,
$html$<div class="frame">
<h1 class="framed">재 직 ( 취 업 ) 증 명 서</h1>
<table class="cert">
<colgroup><col style="width:18%"><col style="width:20%"><col style="width:23%"><col style="width:14%"><col style="width:25%"></colgroup>
<tr><th>성 &nbsp; 명</th><td colspan="2">{{input.name}}</td><th>생년월일</th><td>{{input.birth | date}}</td></tr>
<tr><th>주 &nbsp; 소</th><td colspan="4">{{input.address}}</td></tr>
<tr><th rowspan="5">종 사 업 체</th><th>업 체 명</th><td>{{company.legal_name}}</td><th>전 화</th><td>{{company.phone}}</td></tr>
<tr><th>업체 소재지</th><td colspan="3">{{company.hq_address}}</td></tr>
<tr><th>업 태</th><td>{{company.biz_type}}</td><th>종 목</th><td>{{company.biz_item}}</td></tr>
<tr><th>취업일</th><th>근무부서</th><th colspan="2">담당업무</th></tr>
<tr><td class="c">{{input.hired_on | date}}</td><td class="c">{{input.department}}</td><td class="c" colspan="2">{{input.duty}}</td></tr>
<tr><th>용 &nbsp; 도</th><td colspan="4">{{input.purpose}}</td></tr>
</table>
<p class="sentence">위와 같이 재직(취업)하고 있음을 증명합니다.</p>
<div class="sign">
  <p class="date">{{doc.issued_on | date}}</p>
  <p class="ceo">대표이사 &nbsp; {{company.ceo_name}} &nbsp; {{seal}}</p>
  <p class="company">{{company.legal_name}}</p>
</div>
</div>
<p class="docno">{{doc.no}}</p>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('retirement_cert', '퇴직증명서', '증명서', '퇴직', false, 3) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'name', '{legal_name,ceo_name,hq_address,phone,biz_type,biz_item}',
$json$[
 {
  "key": "name",
  "label": "성명",
  "type": "text",
  "required": true,
  "max": 50
 },
 {
  "key": "birth",
  "label": "생년월일",
  "type": "date"
 },
 {
  "key": "address",
  "label": "주소",
  "type": "text",
  "max": 200
 },
 {
  "key": "hired_on",
  "label": "입사일",
  "type": "date",
  "required": true
 },
 {
  "key": "left_on",
  "label": "퇴직일",
  "type": "date",
  "required": true,
  "after": "hired_on"
 },
 {
  "key": "department",
  "label": "근무부서",
  "type": "text",
  "max": 50
 },
 {
  "key": "duty",
  "label": "담당업무",
  "type": "text",
  "max": 100
 },
 {
  "key": "purpose",
  "label": "용도",
  "type": "text",
  "required": true,
  "max": 100,
  "hint": "예: 이직 회사 제출용"
 }
]$json$,
$html$<div class="frame">
<h1 class="framed">퇴 직 증 명 서</h1>
<table class="cert">
<colgroup><col style="width:18%"><col style="width:20%"><col style="width:23%"><col style="width:14%"><col style="width:25%"></colgroup>
<tr><th>성 &nbsp; 명</th><td colspan="2">{{input.name}}</td><th>생년월일</th><td>{{input.birth | date}}</td></tr>
<tr><th>주 &nbsp; 소</th><td colspan="4">{{input.address}}</td></tr>
<tr><th rowspan="5">종 사 업 체</th><th>업 체 명</th><td>{{company.legal_name}}</td><th>전 화</th><td>{{company.phone}}</td></tr>
<tr><th>업체 소재지</th><td colspan="3">{{company.hq_address}}</td></tr>
<tr><th>업 태</th><td>{{company.biz_type}}</td><th>종 목</th><td>{{company.biz_item}}</td></tr>
<tr><th>근무기간</th><th>근무부서</th><th colspan="2">담당업무</th></tr>
<tr><td class="c">{{input.hired_on | dots}}<br>~ {{input.left_on | dots}}</td><td class="c">{{input.department}}</td><td class="c" colspan="2">{{input.duty}}</td></tr>
<tr><th>용 &nbsp; 도</th><td colspan="4">{{input.purpose}}</td></tr>
</table>
<p class="sentence">위와 같이 근무하고 퇴직하였음을 증명합니다.</p>
<div class="sign">
  <p class="date">{{doc.issued_on | date}}</p>
  <p class="ceo">대표이사 &nbsp; {{company.ceo_name}} &nbsp; {{seal}}</p>
  <p class="company">{{company.legal_name}}</p>
</div>
</div>
<p class="docno">{{doc.no}}</p>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('power_of_attorney', '위임장', '대외 문서', '위임', true, 4) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'agent_name', '{legal_name,ceo_name,hq_address,phone,biz_no}',
$json$[
 {
  "key": "agent_name",
  "label": "수임인(대리인) 성명",
  "type": "text",
  "required": true,
  "max": 50
 },
 {
  "key": "agent_birth",
  "label": "수임인 생년월일",
  "type": "date"
 },
 {
  "key": "agent_address",
  "label": "수임인 주소",
  "type": "text",
  "max": 200
 },
 {
  "key": "agent_phone",
  "label": "수임인 연락처",
  "type": "text",
  "max": 30
 },
 {
  "key": "agent_relation",
  "label": "위임인과의 관계",
  "type": "text",
  "max": 50,
  "hint": "예: 직원 (재무회계 과장)"
 },
 {
  "key": "matters",
  "label": "위임 내용",
  "type": "textarea",
  "required": true,
  "max": 2000,
  "hint": "맡기는 일을 구체적으로 적으세요"
 },
 {
  "key": "valid_until",
  "label": "위임 기한",
  "type": "date"
 },
 {
  "key": "submit_to",
  "label": "제출처",
  "type": "text",
  "max": 100
 }
]$json$,
$html$<h1>위 &nbsp; 임 &nbsp; 장</h1>
<h2>위임인</h2>
<table class="info">
<tr><th>법인명</th><td>{{company.legal_name}}</td><th>대표자</th><td>{{company.ceo_name}}</td></tr>
<tr><th>사업자등록번호</th><td>{{company.biz_no}}</td><th>전화</th><td>{{company.phone}}</td></tr>
<tr><th>주소</th><td colspan="3">{{company.hq_address}}</td></tr>
</table>
<h2>수임인</h2>
<table class="info">
<tr><th>성명</th><td>{{input.agent_name}}</td><th>생년월일</th><td>{{input.agent_birth | date}}</td></tr>
<tr><th>관계</th><td>{{input.agent_relation}}</td><th>연락처</th><td>{{input.agent_phone}}</td></tr>
<tr><th>주소</th><td colspan="3">{{input.agent_address}}</td></tr>
</table>
<h2>위임 내용</h2>
<div class="text box">{{input.matters}}</div>
{{#if input.valid_until}}<p>위임 기한: {{input.valid_until | date}}까지</p>{{/if}}
<p class="sentence">위임인은 위 수임인에게 위 내용에 관한 권한을 위임합니다.</p>
<div class="sign">
  <p class="date">{{doc.issued_on | date}}</p>
  <p class="ceo">대표이사 &nbsp; {{company.ceo_name}} &nbsp; {{seal}}</p>
  <p class="company">{{company.legal_name}}</p>
</div>
{{#if input.submit_to}}<p class="to">{{input.submit_to}} 귀중</p>{{/if}}
<p class="docno">{{doc.no}}</p>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('seal_registration', '사용인감계', '대외 문서', '인감', true, 5) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'submit_to', '{legal_name,ceo_name,hq_address,phone,biz_no}',
$json$[
 {
  "key": "submit_to",
  "label": "제출처",
  "type": "text",
  "required": true,
  "max": 100
 },
 {
  "key": "purpose",
  "label": "사용 용도",
  "type": "text",
  "required": true,
  "max": 200,
  "hint": "예: ○○ 계약 체결 및 대금 청구"
 }
]$json$,
$html$<h1>사 용 인 감 계</h1>
<table class="stamps"><tr><th>사용인감</th><th>법인인감</th></tr><tr><td></td><td></td></tr></table>
<p class="sentence left">위 사용인감은 당사가 사용하는 인감으로, 아래 용도에 사용하기 위하여 사용인감계를 제출합니다. 이 인감의 사용으로 생기는 모든 책임은 당사가 지겠습니다.</p>
<table class="info">
<tr><th>사용 용도</th><td>{{input.purpose}}</td></tr>
<tr><th>붙임</th><td>법인인감증명서 1부</td></tr>
</table>
<div class="sign"><p class="date">{{doc.issued_on | date}}</p></div>
<table class="info">
<tr><th>법인명</th><td>{{company.legal_name}}</td></tr>
<tr><th>사업자등록번호</th><td>{{company.biz_no}}</td></tr>
<tr><th>주소</th><td>{{company.hq_address}}</td></tr>
<tr><th>대표이사</th><td>{{company.ceo_name}} &nbsp; (법인인감)</td></tr>
</table>
<p class="to">{{input.submit_to}} 귀중</p>
<p class="docno">{{doc.no}}</p>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('confirmation', '확인서', '대외 문서', '확인', false, 6) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'subject', '{legal_name,ceo_name,hq_address,phone,biz_no}',
$json$[
 {
  "key": "subject",
  "label": "제목",
  "type": "text",
  "required": true,
  "max": 150
 },
 {
  "key": "target",
  "label": "확인 대상",
  "type": "text",
  "max": 200,
  "hint": "예: 차량번호, 공사명, 성명"
 },
 {
  "key": "body",
  "label": "확인 내용",
  "type": "textarea",
  "required": true,
  "max": 5000
 },
 {
  "key": "submit_to",
  "label": "제출처",
  "type": "text",
  "max": 100
 }
]$json$,
$html$<h1>확 &nbsp; 인 &nbsp; 서</h1>
<table class="info">
<tr><th>제목</th><td>{{input.subject}}</td></tr>
{{#if input.target}}<tr><th>확인 대상</th><td>{{input.target}}</td></tr>{{/if}}
</table>
<div class="text">{{input.body}}</div>
<p class="sentence">위 내용이 사실임을 확인합니다.</p>
<div class="sign">
  <p class="date">{{doc.issued_on | date}}</p>
  <p class="ceo">대표이사 &nbsp; {{company.ceo_name}} &nbsp; {{seal}}</p>
  <p class="company">{{company.legal_name}}</p>
</div>
<p class="sub">사업자등록번호 {{company.biz_no}} · {{company.hq_address}} · {{company.phone}}</p>
{{#if input.submit_to}}<p class="to">{{input.submit_to}} 귀중</p>{{/if}}
<p class="docno">{{doc.no}}</p>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('shareholder_register', '주주명부', '법인 문서', '주주', true, 7) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'as_of', '{legal_name,ceo_name,hq_address,phone,corp_reg_no}',
$json$[
 {
  "key": "as_of",
  "label": "기준일",
  "type": "date",
  "required": true
 },
 {
  "key": "par_value",
  "label": "1주의 금액(원)",
  "type": "number",
  "required": true
 },
 {
  "key": "holders",
  "label": "주주",
  "type": "rows",
  "required": true,
  "sum": "shares",
  "columns": [
   {
    "key": "name",
    "label": "성명(명칭)",
    "type": "text",
    "required": true,
    "max": 50
   },
   {
    "key": "birth",
    "label": "생년월일",
    "type": "date"
   },
   {
    "key": "address",
    "label": "주소",
    "type": "text",
    "required": true,
    "max": 200
   },
   {
    "key": "kind",
    "label": "주식 종류",
    "type": "text",
    "required": true,
    "max": 20,
    "default": "보통주"
   },
   {
    "key": "shares",
    "label": "주식 수",
    "type": "number",
    "required": true
   },
   {
    "key": "acquired_on",
    "label": "취득일",
    "type": "date"
   }
  ]
 }
]$json$,
$html$<h1>주 &nbsp; 주 &nbsp; 명 &nbsp; 부</h1>
<table class="info">
<tr><th>법인명</th><td>{{company.legal_name}}</td><th>법인등록번호</th><td>{{company.corp_reg_no}}</td></tr>
<tr><th>기준일</th><td>{{input.as_of | date}}</td><th>1주의 금액</th><td>{{input.par_value | won}}</td></tr>
<tr><th>발행주식 총수</th><td>{{input.holders_sum | number}}주</td><th>자본금</th><td>{{company.capital | won}}</td></tr>
</table>
<table class="list">
<thead><tr><th>번호</th><th>성명(명칭)</th><th>생년월일</th><th>주소</th><th>종류</th><th>주식 수</th><th>지분율</th><th>취득일</th></tr></thead>
<tbody>{{#each input.holders}}<tr><td class="c">{{row.index}}</td><td>{{row.name}}</td><td class="c">{{row.birth | dots}}</td><td>{{row.address}}</td><td class="c">{{row.kind}}</td><td class="r">{{row.shares | number}}</td><td class="r">{{row.percent}}</td><td class="c">{{row.acquired_on | dots}}</td></tr>{{/each}}</tbody>
<tfoot><tr><th colspan="5">합계</th><td class="r">{{input.holders_sum | number}}</td><td class="r">100%</td><td></td></tr></tfoot>
</table>
<p class="sentence">위 내용이 본점에 비치된 주주명부와 다름없음을 증명합니다.</p>
<div class="sign">
  <p class="date">{{doc.issued_on | date}}</p>
  <p class="ceo">대표이사 &nbsp; {{company.ceo_name}} &nbsp; {{seal}}</p>
  <p class="company">{{company.legal_name}}</p>
</div>
<p class="docno">{{doc.no}}</p>$html$ from t;
