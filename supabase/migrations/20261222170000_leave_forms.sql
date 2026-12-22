-- 9단계: 연차 대체사용 합의서(근로자대표 선임서, 조기퇴근 계획표 포함)와 월별 확인서.
-- 합의서와 선임서의 문구는 회사가 쓰던 양식을 따른다. 실제 직원 정보는 넣지 않는다.

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('leave_agreement', '연차휴가 대체사용 합의서', '연차 합의·확인', '연차합의', true, 18) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'year', '{legal_name,ceo_name}',
$json$[
 {
  "key": "year",
  "label": "대상 연도",
  "type": "text",
  "required": true,
  "max": 10,
  "hint": "예: 2027년"
 },
 {
  "key": "rep_name",
  "label": "근로자대표",
  "type": "employee",
  "required": true,
  "max": 50,
  "pool": "active",
  "fill": {
   "rep_team": "team",
   "rep_phone": "phone"
  }
 },
 {
  "key": "rep_team",
  "label": "근로자대표 소속·직위",
  "type": "text",
  "max": 100
 },
 {
  "key": "rep_phone",
  "label": "근로자대표 연락처",
  "type": "text",
  "max": 30
 },
 {
  "key": "summer",
  "label": "① 하계휴가 사용일",
  "type": "text",
  "max": 200,
  "hint": "정해졌으면 적습니다. 예: 8월 2일~4일"
 },
 {
  "key": "bridge",
  "label": "④ 징검다리 휴무일",
  "type": "text",
  "max": 200,
  "hint": "정해졌으면 적습니다. 예: 5월 4일"
 },
 {
  "key": "early_note",
  "label": "조기퇴근 조항",
  "type": "textarea",
  "required": true,
  "max": 1000,
  "default": "1주 소정근무일(월~금) 중 직원의 실질적 조기퇴근(또는 출근시간조정)이 가능하도록 직원이 희망하는 요일에 2시간(주1회, 월 4회 이상)의 휴무시간을 부여하며, 해당 시간(월 8시간)에 대하여 연차휴가대체사용으로 합의함"
 },
 {
  "key": "plan",
  "label": "조기퇴근 계획표",
  "type": "rows",
  "columns": [
   {
    "key": "month",
    "label": "월",
    "type": "text",
    "required": true,
    "max": 10
   },
   {
    "key": "everyone",
    "label": "전원 조기퇴근",
    "type": "text",
    "max": 200
   },
   {
    "key": "split",
    "label": "나누어 조기퇴근",
    "type": "textarea",
    "max": 1000
   },
   {
    "key": "count",
    "label": "1인당 횟수",
    "type": "text",
    "max": 10
   }
  ]
 },
 {
  "key": "signers",
  "label": "선임 서명자",
  "type": "rows",
  "required": true,
  "columns": [
   {
    "key": "name",
    "label": "성명",
    "type": "text",
    "required": true,
    "max": 50
   },
   {
    "key": "team",
    "label": "소속·직위",
    "type": "text",
    "max": 100
   }
  ]
 }
]$json$,
$html$<div class="notice agree"><h1>연차휴가 대체사용 합의서</h1><p class="law">{{input.year}}</p>
<p>{{company.legal_name}}와(과) 근로자대표 {{input.rep_name}}은(는) 근로기준법상 연차휴가를 부여함에 있어, 근로기준법에 의거하여 다음과 같이 특정일에 휴무함으로써 연차유급휴가사용에 갈음함에 합의한다. 다만, 주휴일과 중복될 경우에는 주휴일을 사용한 것으로 본다.</p>
<p class="c gap">- 다 &nbsp; &nbsp; 음 -</p>
<p>1. 사업장명: {{company.legal_name}} {{site.name}}</p>
<p>2. 대체 사용하고자 하는 휴가: 근로기준법에 의한 연차유급휴가</p>
<p>3. 휴가대체 사용일</p>
<div class="items"><p>① 하계휴가사용일{{#if input.summer}}: {{input.summer}}{{/if}}</p>
<p>② 경조휴가사용일(당사자 경조휴가사유발생 및 그 신청에 따름)</p>
<p>③ 소정근무일 중 휴무사용 (시간분할사용포함)</p>
<p>④ 징검다리 휴무일(휴일과 휴일 사이에 끼어 있는 소정근무일 중 회사가 미리 지정하여 전 직원이 함께 휴무하는 날){{#if input.bridge}}: {{input.bridge}}{{/if}}</p></div>
<p class="gap">※ {{input.early_note}}</p>
<p class="gap">※ 첨부: 근로자대표 선임서{{#if input.plan}}, 조기퇴근 계획표{{/if}}</p>
<div class="sign"><p class="date">{{doc.issued_on | date}}</p>
<table class="signs"><tr><th>사 용 자</th><td>{{company.legal_name}} 대표이사 {{company.ceo_name}}</td><td>{{seal}}</td></tr>
<tr><th>근로자대표</th><td>{{input.rep_name}}</td><td>(인)</td></tr></table></div></div>
<div class="notice agree next"><h1>근로자대표 선임서</h1>
<h2>◆ 근로자대표</h2>
<table class="info"><tr><th>성명</th><td>{{input.rep_name}}</td></tr><tr><th>소속·직위</th><td>{{input.rep_team}}</td></tr><tr><th>연락처</th><td>{{input.rep_phone}}</td></tr></table>
<h2 class="c gap">• 위임사항 •</h2>
<p>근로기준법에 근거한 연차유급휴가의 대체사용과 관련하여 상기 수임인을 근로자대표로 선임하여 연차휴가대체사용에 관한 합의권한에 대하여 포괄 위임합니다.</p>
<table class="info days gap"><tr><th>연번</th><th>성명</th><th>소속·직위</th><th>날인 또는 서명</th></tr>
{{#each input.signers}}<tr class="tall"><td>{{row.index}}</td><td>{{row.name}}</td><td>{{row.team}}</td><td></td></tr>{{/each}}</table>
<p class="c gap">{{doc.issued_on | date}}</p></div>
{{#if input.plan}}<div class="notice agree next"><h1>{{input.year}} 조기퇴근 계획표</h1><p class="law">조기퇴근 1회 = 2시간</p>
<table class="info days plan"><tr><th>월</th><th>전원 조기퇴근</th><th>나누어 조기퇴근</th><th>1인당 횟수</th></tr>
{{#each input.plan}}<tr><td>{{row.month}}</td><td>{{row.everyone}}</td><td class="left pre">{{row.split}}</td><td>{{row.count}}</td></tr>{{/each}}</table></div>{{/if}}$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('leave_monthly_confirm', '월별 연차 사용 확인서', '연차 합의·확인', '연차확인', true, 19) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'month', '{legal_name,ceo_name}',
$json$[
 {
  "key": "month",
  "label": "대상 월",
  "type": "text",
  "required": true,
  "max": 20,
  "hint": "예: 2027년 1월"
 },
 {
  "key": "statement",
  "label": "확인 문구",
  "type": "textarea",
  "required": true,
  "max": 1000
 },
 {
  "key": "people",
  "label": "직원별 내역",
  "type": "rows",
  "required": true,
  "columns": [
   {
    "key": "name",
    "label": "성명",
    "type": "text",
    "required": true,
    "max": 50
   },
   {
    "key": "early",
    "label": "조기퇴근한 날",
    "type": "text",
    "max": 200
   },
   {
    "key": "times",
    "label": "횟수",
    "type": "text",
    "max": 10
   },
   {
    "key": "off",
    "label": "연차·반차 등",
    "type": "text",
    "max": 300
   },
   {
    "key": "used",
    "label": "연차 차감(일)",
    "type": "text",
    "max": 10
   },
   {
    "key": "left",
    "label": "월말 남은 연차(일)",
    "type": "text",
    "max": 40
   }
  ]
 }
]$json$,
$html$<div class="notice"><h1>{{input.month}} 조기퇴근·연차 사용 확인서</h1><p class="law">{{company.legal_name}} {{site.name}} · {{doc.no}}</p>
<p>{{input.statement}}</p>
<table class="info days confirm"><thead><tr><th>번호</th><th>성명</th><th>조기퇴근한 날</th><th>횟수</th><th>연차·반차 등</th><th>연차 차감</th><th>월말 남은 연차</th><th>확인일</th><th>본인 서명</th></tr></thead><tbody>
{{#each input.people}}<tr class="tall"><td>{{row.index}}</td><td>{{row.name}}</td><td>{{row.early}}</td><td>{{row.times}}</td><td>{{row.off}}</td><td>{{row.used}}</td><td>{{row.left}}</td><td></td><td></td></tr>{{/each}}</tbody></table>
<p class="gap">※ 내용이 실제와 다르면 서명하지 말고 담당자에게 알려 주세요.</p>
<div class="sign"><p>작성일: {{doc.issued_on | date}}</p><p class="ceo">{{company.legal_name}} &nbsp; 대표이사 {{company.ceo_name}} &nbsp; {{seal}}</p></div></div>$html$ from t;
