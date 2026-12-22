-- 8단계: 연차 사용촉진 통지서 4종과, 할 일에서 해당 화면으로 가는 연결.
-- 문구는 회사가 쓰던 '연차 사용촉진 통보서 2027' 양식을 따른다. 고칠 때는 새 마이그레이션에서 다음 version을 추가한다.

-- 어느 할 일에서 만든 문서인지. 만들 때만 적고 바꾸지 않는다.
alter table public.documents add column source_key text check (char_length(source_key) <= 100);
create index documents_source_idx on public.documents (source_key) where source_key is not null;
grant insert (source_key) on public.documents to authenticated;

-- 직접 적은 할 일에 연결할 화면. 앱 안의 주소만 받는다.
alter table public.tasks add column link text check (link ~ '^/[a-z][a-z0-9/?=_-]{0,99}$');

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('leave_annual_1', '연차 1차 촉구서', '연차 사용촉진', '연차촉구', true, 20) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'name', '{legal_name,ceo_name}',
$json$[
 {
  "key": "name",
  "label": "성명",
  "type": "employee",
  "required": true,
  "max": 50,
  "pool": "active",
  "fill": {
   "department": "team",
   "hired_on": "hired_on"
  }
 },
 {
  "key": "department",
  "label": "부서·직위",
  "type": "text",
  "max": 100
 },
 {
  "key": "hired_on",
  "label": "입사일",
  "type": "date",
  "required": true
 },
 {
  "key": "kind",
  "label": "통보 구분",
  "type": "text",
  "required": true,
  "max": 50,
  "hint": "예: 2027년 연차"
 },
 {
  "key": "period_start",
  "label": "연차 사용기간 시작",
  "type": "date",
  "required": true
 },
 {
  "key": "period_end",
  "label": "연차 사용기간 끝",
  "type": "date",
  "required": true,
  "after": "period_start"
 },
 {
  "key": "granted",
  "label": "발생 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "예: 15"
 },
 {
  "key": "used",
  "label": "사용 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "예: 3.5"
 },
 {
  "key": "remaining",
  "label": "미사용(잔여) 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "발생 일수 - 사용 일수"
 },
 {
  "key": "basis_on",
  "label": "기준일",
  "type": "date",
  "required": true
 },
 {
  "key": "planned",
  "label": "이미 날짜가 정해진 일수(연차 대체)",
  "type": "text",
  "max": 6,
  "hint": "없으면 비워 둡니다"
 },
 {
  "key": "designate_by",
  "label": "회사가 날짜를 정해 알리는 기한",
  "type": "date",
  "required": true
 }
]$json$,
$html$<div class="notice"><h1>연차 유급휴가 사용 촉진 통보서 (1차)</h1><p class="law">근로기준법 제61조 제1항 제1호</p>
<table class="info">
<tr><th>성명</th><td>{{input.name}}</td><th>부서·직위</th><td>{{input.department}}</td></tr>
<tr><th>입사일</th><td>{{input.hired_on | date}}</td><th>통보 구분</th><td>{{input.kind}}</td></tr>
</table>
<h2>1. 연차 사용기간: {{input.period_start | date}} ~ {{input.period_end | date}}</h2>
<h2>2. 연차 유급휴가 현황</h2>
<table class="info days"><tr><th>발생 일수</th><th>사용 일수</th><th>미사용(잔여) 일수</th><th>기준일</th></tr>
<tr><td>{{input.granted}}일</td><td>{{input.used}}일</td><td><strong>{{input.remaining}}일</strong></td><td>{{input.basis_on | date}}</td></tr></table>
{{#if input.planned}}<p>※ 미사용 일수 중 {{input.planned}}일은 연차 대체 합의로 사용할 날짜가 이미 정해져 있습니다. 나머지 일수의 사용 시기를 알려 주시기 바랍니다.</p>{{/if}}
<h2>3. 요청 사항</h2>
<p>회사는 근로기준법 제61조 제1항 제1호에 따라 귀하의 미사용 연차 유급휴가 일수를 위와 같이 알려 드립니다. 이 통보서를 받은 날부터 10일 이내에 미사용 휴가의 사용 시기를 정하여 뒤쪽 회신서로 회사에 알려 주시기 바랍니다.</p>
<h2>4. 안내</h2>
<p>10일 이내에 사용 시기를 알리지 않거나 일부만 알리면, 회사가 {{input.designate_by | date}}까지 나머지 휴가의 사용 시기를 정하여 서면으로 통보합니다. 회사의 촉진 조치에도 휴가를 사용하지 않아 사용기간이 끝나 소멸되면, 근로기준법 제61조에 따라 미사용 연차에 대한 금전 보상은 지급되지 않습니다.</p>
<p>※ 이 통보서는 근로기준법 제61조에 따른 서면 촉구입니다.</p>
<div class="sign"><p>통보일: {{doc.issued_on | date}}</p><p class="ceo">{{company.legal_name}} &nbsp; 대표이사 {{company.ceo_name}} &nbsp; {{seal}}</p></div>
<div class="receipt"><p class="cut">자르는 선</p><h2 class="c">수 령 확 인</h2><p class="c">본인은 위 연차 유급휴가 사용 촉진 통보서를 받았습니다. ({{doc.no}})</p>
<p class="c blanks">수령일: 20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 &nbsp; &nbsp; &nbsp; 성명: {{input.name}} &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p></div></div>
<div class="notice next"><h1>연차 유급휴가 사용 시기 회신서</h1><p class="law">직원 작성 → 촉구서를 받은 날부터 10일 이내에 회사에 제출</p>
<table class="info">
<tr><th>성명</th><td>{{input.name}}</td><th>부서·직위</th><td>{{input.department}}</td></tr>
<tr><th>촉구서 받은 날</th><td>20 &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; .</td><th>회신 기한(10일)</th><td>20 &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; .</td></tr>
</table>
<h2>본인은 미사용 연차 유급휴가를 아래 날짜에 사용하겠습니다.</h2>
<table class="info days"><tr><th>번호</th><th>휴가 사용일</th><th>일수</th><th>비고</th></tr><tr><td>1</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>2</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>3</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>4</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>5</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>6</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>7</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>8</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>9</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>10</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><th colspan="2">합계</th><td>일</td><td></td></tr></table>
<p>※ 일부만 적어 내면 적지 않은 나머지 일수는 회사가 사용 날짜를 정해 서면으로 알려 드립니다.</p>
<div class="sign"><p>회신일: 20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일</p><p>작성자: {{input.name}} &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p><p>{{company.legal_name}} 대표 귀하</p></div>
<p>회사 접수: 20 &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; 접수자: &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p></div>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('leave_annual_2', '연차 2차 지정 통보서', '연차 사용촉진', '연차지정', true, 21) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'name', '{legal_name,ceo_name}',
$json$[
 {
  "key": "name",
  "label": "성명",
  "type": "employee",
  "required": true,
  "max": 50,
  "pool": "active",
  "fill": {
   "department": "team",
   "hired_on": "hired_on"
  }
 },
 {
  "key": "department",
  "label": "부서·직위",
  "type": "text",
  "max": 100
 },
 {
  "key": "hired_on",
  "label": "입사일",
  "type": "date",
  "required": true
 },
 {
  "key": "kind",
  "label": "통보 구분",
  "type": "text",
  "required": true,
  "max": 50,
  "hint": "예: 2027년 연차"
 },
 {
  "key": "period_start",
  "label": "연차 사용기간 시작",
  "type": "date",
  "required": true
 },
 {
  "key": "period_end",
  "label": "연차 사용기간 끝",
  "type": "date",
  "required": true,
  "after": "period_start"
 },
 {
  "key": "first_received_on",
  "label": "1차 촉구서를 받은 날",
  "type": "date",
  "required": true
 },
 {
  "key": "reply_by",
  "label": "회신 기한",
  "type": "date",
  "required": true,
  "after": "first_received_on"
 },
 {
  "key": "unset",
  "label": "사용 시기를 정하지 않은 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "예: 4"
 },
 {
  "key": "days",
  "label": "지정한 휴가 사용일",
  "type": "rows",
  "required": true,
  "sum": "amount",
  "columns": [
   {
    "key": "day",
    "label": "휴가 사용일",
    "type": "date",
    "required": true
   },
   {
    "key": "amount",
    "label": "일수",
    "type": "text",
    "required": true,
    "max": 4,
    "default": "1"
   },
   {
    "key": "note",
    "label": "비고",
    "type": "text",
    "max": 50
   }
  ]
 }
]$json$,
$html$<div class="notice"><h1>연차 유급휴가 사용 시기 지정 통보서 (2차)</h1><p class="law">근로기준법 제61조 제1항 제2호</p>
<table class="info">
<tr><th>성명</th><td>{{input.name}}</td><th>부서·직위</th><td>{{input.department}}</td></tr>
<tr><th>입사일</th><td>{{input.hired_on | date}}</td><th>통보 구분</th><td>{{input.kind}}</td></tr>
</table>
<h2>1. 연차 사용기간: {{input.period_start | date}} ~ {{input.period_end | date}}</h2>
<table class="info">
<tr><th>1차 촉구서 받은 날</th><td>{{input.first_received_on | date}}</td><th>회신 기한</th><td>{{input.reply_by | date}}</td></tr>
<tr><th>시기 미지정 일수</th><td colspan="3">사용 시기를 정하지 않은 미사용 일수 <strong>{{input.unset}}일</strong></td></tr>
</table>
<h2>2. 통보 내용</h2>
<p>귀하는 1차 촉구를 받은 날부터 10일 이내에 위 미사용 휴가의 전부 또는 일부에 대한 사용 시기를 회사에 알리지 않았으므로, 회사는 근로기준법 제61조 제1항 제2호에 따라 아래와 같이 휴가 사용일을 지정하여 통보합니다.</p>
<h2>3. 회사가 지정한 휴가 사용일</h2>
<table class="info days"><tr><th>번호</th><th>휴가 사용일</th><th>일수</th><th>비고</th></tr>
{{#each input.days}}<tr><td>{{row.index}}</td><td>{{row.day | date}}</td><td>{{row.amount}}일</td><td>{{row.note}}</td></tr>{{/each}}
<tr><th colspan="2">합계</th><td>{{input.days_sum}}일</td><td></td></tr></table>
<h2>4. 안내</h2>
<p>· 지정한 날에는 출근하지 말고 휴가를 사용해 주십시오. 지정한 날에 출근하더라도 회사는 근로를 받지 않습니다(노무 수령 거부).<br>· 지정한 날에 휴가를 사용하지 않아 사용기간이 끝나 소멸되면, 근로기준법 제61조에 따라 미사용 연차에 대한 금전 보상은 지급되지 않습니다.<br>· 지정일을 바꿔야 할 사정이 있으면 미리 회사와 협의하십시오.</p>
<div class="sign"><p>통보일: {{doc.issued_on | date}}</p><p class="ceo">{{company.legal_name}} &nbsp; 대표이사 {{company.ceo_name}} &nbsp; {{seal}}</p></div>
<div class="receipt"><p class="cut">자르는 선</p><h2 class="c">수 령 확 인</h2><p class="c">본인은 위 연차 유급휴가 사용 시기 지정 통보서를 받았습니다. ({{doc.no}})</p>
<p class="c blanks">수령일: 20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 &nbsp; &nbsp; &nbsp; 성명: {{input.name}} &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p></div></div>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('leave_monthly_1', '월차 1차 촉구서 (1년 미만)', '연차 사용촉진', '월차촉구', true, 22) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'name', '{legal_name,ceo_name}',
$json$[
 {
  "key": "name",
  "label": "성명",
  "type": "employee",
  "required": true,
  "max": 50,
  "pool": "active",
  "fill": {
   "department": "team",
   "hired_on": "hired_on"
  }
 },
 {
  "key": "department",
  "label": "부서·직위",
  "type": "text",
  "max": 100
 },
 {
  "key": "hired_on",
  "label": "입사일",
  "type": "date",
  "required": true
 },
 {
  "key": "kind",
  "label": "통보 구분",
  "type": "text",
  "required": true,
  "max": 50,
  "hint": "예: 정기 촉구, 추가 촉구"
 },
 {
  "key": "period_start",
  "label": "최초 1년 시작(입사일)",
  "type": "date",
  "required": true
 },
 {
  "key": "period_end",
  "label": "최초 1년 끝",
  "type": "date",
  "required": true,
  "after": "period_start"
 },
 {
  "key": "granted",
  "label": "발생 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "예: 15"
 },
 {
  "key": "used",
  "label": "사용 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "예: 3.5"
 },
 {
  "key": "remaining",
  "label": "미사용(잔여) 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "발생 일수 - 사용 일수"
 },
 {
  "key": "basis_on",
  "label": "기준일",
  "type": "date",
  "required": true
 },
 {
  "key": "planned",
  "label": "이미 날짜가 정해진 일수(연차 대체)",
  "type": "text",
  "max": 6,
  "hint": "없으면 비워 둡니다"
 },
 {
  "key": "designate_by",
  "label": "회사가 날짜를 정해 알리는 기한",
  "type": "date",
  "required": true
 }
]$json$,
$html$<div class="notice"><h1>연차 유급휴가 사용 촉진 통보서 (1차·1년 미만)</h1><p class="law">근로기준법 제61조 제2항 제1호 (계속 근로 1년 미만 직원의 매월 발생 연차)</p>
<table class="info">
<tr><th>성명</th><td>{{input.name}}</td><th>부서·직위</th><td>{{input.department}}</td></tr>
<tr><th>입사일</th><td>{{input.hired_on | date}}</td><th>통보 구분</th><td>{{input.kind}}</td></tr>
</table>
<h2>1. 최초 1년 근로기간: {{input.period_start | date}} ~ {{input.period_end | date}}</h2>
<p>이 기간에 매달 개근하여 생긴 연차는 최초 1년 근로기간이 끝나면 소멸됩니다.</p>
<h2>2. 연차 유급휴가 현황</h2>
<table class="info days"><tr><th>발생 일수</th><th>사용 일수</th><th>미사용(잔여) 일수</th><th>기준일</th></tr>
<tr><td>{{input.granted}}일</td><td>{{input.used}}일</td><td><strong>{{input.remaining}}일</strong></td><td>{{input.basis_on | date}}</td></tr></table>
{{#if input.planned}}<p>※ 미사용 일수 중 {{input.planned}}일은 연차 대체 합의로 사용할 날짜가 이미 정해져 있습니다. 나머지 일수의 사용 시기를 알려 주시기 바랍니다.</p>{{/if}}
<h2>3. 요청 사항</h2>
<p>회사는 근로기준법 제61조 제2항 제1호에 따라 귀하의 미사용 연차 유급휴가 일수를 위와 같이 알려 드립니다. 이 통보서를 받은 날부터 10일 이내에 미사용 휴가의 사용 시기를 정하여 뒤쪽 회신서로 회사에 알려 주시기 바랍니다.</p>
<h2>4. 안내</h2>
<p>10일 이내에 사용 시기를 알리지 않거나 일부만 알리면, 회사가 {{input.designate_by | date}}까지 나머지 휴가의 사용 시기를 정하여 서면으로 통보합니다. 회사의 촉진 조치에도 휴가를 사용하지 않아 사용기간이 끝나 소멸되면, 근로기준법 제61조에 따라 미사용 연차에 대한 금전 보상은 지급되지 않습니다.</p>
<p>※ 이 통보서는 근로기준법 제61조에 따른 서면 촉구입니다.</p>
<div class="sign"><p>통보일: {{doc.issued_on | date}}</p><p class="ceo">{{company.legal_name}} &nbsp; 대표이사 {{company.ceo_name}} &nbsp; {{seal}}</p></div>
<div class="receipt"><p class="cut">자르는 선</p><h2 class="c">수 령 확 인</h2><p class="c">본인은 위 연차 유급휴가 사용 촉진 통보서를 받았습니다. ({{doc.no}})</p>
<p class="c blanks">수령일: 20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 &nbsp; &nbsp; &nbsp; 성명: {{input.name}} &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p></div></div>
<div class="notice next"><h1>연차 유급휴가 사용 시기 회신서</h1><p class="law">직원 작성 → 촉구서를 받은 날부터 10일 이내에 회사에 제출</p>
<table class="info">
<tr><th>성명</th><td>{{input.name}}</td><th>부서·직위</th><td>{{input.department}}</td></tr>
<tr><th>촉구서 받은 날</th><td>20 &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; .</td><th>회신 기한(10일)</th><td>20 &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; .</td></tr>
</table>
<h2>본인은 미사용 연차 유급휴가를 아래 날짜에 사용하겠습니다.</h2>
<table class="info days"><tr><th>번호</th><th>휴가 사용일</th><th>일수</th><th>비고</th></tr><tr><td>1</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>2</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>3</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>4</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>5</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>6</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>7</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>8</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>9</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><td>10</td><td>20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 ( &nbsp; &nbsp; )</td><td></td><td></td></tr><tr><th colspan="2">합계</th><td>일</td><td></td></tr></table>
<p>※ 일부만 적어 내면 적지 않은 나머지 일수는 회사가 사용 날짜를 정해 서면으로 알려 드립니다.</p>
<div class="sign"><p>회신일: 20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일</p><p>작성자: {{input.name}} &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p><p>{{company.legal_name}} 대표 귀하</p></div>
<p>회사 접수: 20 &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; . &nbsp; &nbsp; 접수자: &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p></div>$html$ from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, admin_only, sort)
  values ('leave_monthly_2', '월차 2차 지정 통보서 (1년 미만)', '연차 사용촉진', '월차지정', true, 23) returning id
)
insert into public.template_versions (template_id, version, title_field, required_company, fields_schema, body_html)
select id, 1, 'name', '{legal_name,ceo_name}',
$json$[
 {
  "key": "name",
  "label": "성명",
  "type": "employee",
  "required": true,
  "max": 50,
  "pool": "active",
  "fill": {
   "department": "team",
   "hired_on": "hired_on"
  }
 },
 {
  "key": "department",
  "label": "부서·직위",
  "type": "text",
  "max": 100
 },
 {
  "key": "hired_on",
  "label": "입사일",
  "type": "date",
  "required": true
 },
 {
  "key": "kind",
  "label": "통보 구분",
  "type": "text",
  "required": true,
  "max": 50,
  "hint": "예: 정기 촉구, 추가 촉구"
 },
 {
  "key": "period_start",
  "label": "최초 1년 시작(입사일)",
  "type": "date",
  "required": true
 },
 {
  "key": "period_end",
  "label": "최초 1년 끝",
  "type": "date",
  "required": true,
  "after": "period_start"
 },
 {
  "key": "first_received_on",
  "label": "1차 촉구서를 받은 날",
  "type": "date",
  "required": true
 },
 {
  "key": "reply_by",
  "label": "회신 기한",
  "type": "date",
  "required": true,
  "after": "first_received_on"
 },
 {
  "key": "unset",
  "label": "사용 시기를 정하지 않은 일수",
  "type": "text",
  "required": true,
  "max": 6,
  "hint": "예: 4"
 },
 {
  "key": "days",
  "label": "지정한 휴가 사용일",
  "type": "rows",
  "required": true,
  "sum": "amount",
  "columns": [
   {
    "key": "day",
    "label": "휴가 사용일",
    "type": "date",
    "required": true
   },
   {
    "key": "amount",
    "label": "일수",
    "type": "text",
    "required": true,
    "max": 4,
    "default": "1"
   },
   {
    "key": "note",
    "label": "비고",
    "type": "text",
    "max": 50
   }
  ]
 }
]$json$,
$html$<div class="notice"><h1>연차 유급휴가 사용 시기 지정 통보서 (2차·1년 미만)</h1><p class="law">근로기준법 제61조 제2항 제2호 (계속 근로 1년 미만 직원의 매월 발생 연차)</p>
<table class="info">
<tr><th>성명</th><td>{{input.name}}</td><th>부서·직위</th><td>{{input.department}}</td></tr>
<tr><th>입사일</th><td>{{input.hired_on | date}}</td><th>통보 구분</th><td>{{input.kind}}</td></tr>
</table>
<h2>1. 최초 1년 근로기간: {{input.period_start | date}} ~ {{input.period_end | date}}</h2>
<p>이 기간에 매달 개근하여 생긴 연차는 최초 1년 근로기간이 끝나면 소멸됩니다.</p>
<table class="info">
<tr><th>1차 촉구서 받은 날</th><td>{{input.first_received_on | date}}</td><th>회신 기한</th><td>{{input.reply_by | date}}</td></tr>
<tr><th>시기 미지정 일수</th><td colspan="3">사용 시기를 정하지 않은 미사용 일수 <strong>{{input.unset}}일</strong></td></tr>
</table>
<h2>2. 통보 내용</h2>
<p>귀하는 1차 촉구를 받은 날부터 10일 이내에 위 미사용 휴가의 전부 또는 일부에 대한 사용 시기를 회사에 알리지 않았으므로, 회사는 근로기준법 제61조 제2항 제2호에 따라 아래와 같이 휴가 사용일을 지정하여 통보합니다.</p>
<h2>3. 회사가 지정한 휴가 사용일</h2>
<table class="info days"><tr><th>번호</th><th>휴가 사용일</th><th>일수</th><th>비고</th></tr>
{{#each input.days}}<tr><td>{{row.index}}</td><td>{{row.day | date}}</td><td>{{row.amount}}일</td><td>{{row.note}}</td></tr>{{/each}}
<tr><th colspan="2">합계</th><td>{{input.days_sum}}일</td><td></td></tr></table>
<h2>4. 안내</h2>
<p>· 지정한 날에는 출근하지 말고 휴가를 사용해 주십시오. 지정한 날에 출근하더라도 회사는 근로를 받지 않습니다(노무 수령 거부).<br>· 지정한 날에 휴가를 사용하지 않아 사용기간이 끝나 소멸되면, 근로기준법 제61조에 따라 미사용 연차에 대한 금전 보상은 지급되지 않습니다.<br>· 지정일을 바꿔야 할 사정이 있으면 미리 회사와 협의하십시오.</p>
<div class="sign"><p>통보일: {{doc.issued_on | date}}</p><p class="ceo">{{company.legal_name}} &nbsp; 대표이사 {{company.ceo_name}} &nbsp; {{seal}}</p></div>
<div class="receipt"><p class="cut">자르는 선</p><h2 class="c">수 령 확 인</h2><p class="c">본인은 위 연차 유급휴가 사용 시기 지정 통보서를 받았습니다. ({{doc.no}})</p>
<p class="c blanks">수령일: 20 &nbsp; &nbsp; 년 &nbsp; &nbsp; 월 &nbsp; &nbsp; 일 &nbsp; &nbsp; &nbsp; 성명: {{input.name}} &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; &nbsp; (서명)</p></div></div>$html$ from t;

