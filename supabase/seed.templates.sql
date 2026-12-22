-- 자동 생성 파일: npm run templates:seed (직접 수정 금지)

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('employment_cert', '재직·경력증명서', '인사급여', '증명', null, array['admin']::public.app_role[], array['company.legal_name','company.biz_no','company.ceo_name','site.address']::text[], 'ready'::public.template_status, 3, '법인명·사업자번호·대표자가 자동으로 들어가는 재직·경력증명서')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="cert">
  <div class="cert-no">제 {{doc.no}} 호</div>
  <h1 class="cert-title">{{#if input.cert_type == "경력증명서"}}경 력 증 명 서{{else}}재 직 증 명 서{{/if}}</h1>

  <table class="grid">
    <tr><th rowspan="3" class="group">인적사항</th><th>성&nbsp;&nbsp;&nbsp;&nbsp;명</th><td colspan="3">{{input.employee.name}}</td></tr>
    <tr><th>소속부서</th><td>{{input.employee.department}}</td><th>직&nbsp;&nbsp;&nbsp;&nbsp;위</th><td>{{input.employee.position}}</td></tr>
    <tr><th>담당업무</th><td colspan="3">{{input.duties}}</td></tr>
    <tr><th rowspan="2" class="group">{{#if input.cert_type == "경력증명서"}}경력사항{{else}}재직사항{{/if}}</th>
        <th>근무기간</th>
        <td colspan="3">{{input.period_from | date}} ~ {{#if input.period_to}}{{input.period_to | date}}{{else}}현재{{/if}}</td></tr>
    <tr><th>근 무 지</th><td colspan="3">{{site.name}} ({{site.full_address}})</td></tr>
    <tr><th colspan="2">용&nbsp;&nbsp;&nbsp;&nbsp;도</th><td colspan="3">{{input.purpose}}</td></tr>
    {{#if input.submit_to}}<tr><th colspan="2">제 출 처</th><td colspan="3">{{input.submit_to}}</td></tr>{{/if}}
  </table>

  <p class="statement">
    위 사람은 당사에 {{#if input.cert_type == "경력증명서"}}위와 같이 근무하였음{{else}}현재 재직하고 있음{{/if}}을 증명합니다.
  </p>
  <p class="date">{{doc.issued_on | date}}</p>

  <table class="issuer">
    <tr><th>회 사 명</th><td>{{company.legal_name}}</td></tr>
    <tr><th>사업자등록번호</th><td>{{company.biz_no}}</td></tr>
    <tr><th>주&nbsp;&nbsp;&nbsp;&nbsp;소</th><td>{{site.full_address}}</td></tr>
    <tr><th>대 표 이 사</th><td class="ceo">{{company.ceo_name}}
      <span class="seal-wrap">{{#if brand.seal_url}}<img class="seal" src="{{brand.seal_url}}" alt="직인">{{else}}(인){{/if}}</span></td></tr>
  </table>
</div>
$tpl$, $tpl$[{"key":"cert_type","label":"증명서 종류","type":"select","options":["재직증명서","경력증명서"],"required":true,"default":"재직증명서","titleSource":true},{"key":"employee","label":"대상 직원","type":"employee","required":true,"subject":true},{"key":"duties","label":"담당업무","type":"text"},{"key":"period_from","label":"근무 시작일","type":"date","required":true,"autofill":{"from":"employee","prop":"hired_on"}},{"key":"period_to","label":"근무 종료일 (재직 중이면 비움)","type":"date","autofill":{"from":"employee","prop":"left_on"}},{"key":"purpose","label":"용도","type":"text","required":true,"placeholder":"예: 금융기관 제출"},{"key":"submit_to","label":"제출처","type":"text"}]$tpl$::jsonb, $tpl$.cert { padding-top: 4mm; }
.cert-no { font-size: 9.5pt; color: #444; }
.cert-title { text-align: center; font-size: 26pt; font-weight: 700; letter-spacing: 0.25em; margin: 14mm 0 12mm; }
.grid { width: 100%; border-collapse: collapse; font-size: 11pt; }
.grid th, .grid td { border: 1px solid #333; padding: 3.2mm 3mm; }
.grid th { background: #f5f5f4; font-weight: 700; width: 26mm; white-space: nowrap; text-align: center; }
.grid th.group { width: 22mm; }
.statement { font-size: 13pt; text-align: center; margin: 22mm 0 10mm; line-height: 1.8; }
.date { font-size: 12pt; text-align: center; margin-bottom: 18mm; }
.issuer { margin: 0 auto; border-collapse: collapse; font-size: 12pt; }
.issuer th { text-align: left; font-weight: 700; padding: 2mm 8mm 2mm 0; white-space: nowrap; }
.issuer td { padding: 2mm 0; }
.issuer .ceo { font-weight: 700; font-size: 14pt; }
.seal-wrap { position: relative; display: inline-block; margin-left: 6mm; font-weight: 400; font-size: 11pt; color: #555; }
.seal { position: absolute; left: -6mm; top: -9mm; width: 20mm; height: 20mm; object-fit: contain; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('expense_request', '지출결의서', '회계재무', '지출', null, array['admin','manager']::public.app_role[], array['company.legal_name']::text[], 'soon'::public.template_status, 8, '지출결의서 (뼈대). 결재 흐름은 6주차에 결재선과 연결합니다.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">지 출 결 의 서</h1>
  <table class="grid">
    <tr><th>법인명</th><td>{{company.legal_name}}</td></tr>
    <tr><th>부서</th><td>{{input.department}}</td></tr>
    <tr><th>결재권자</th><td>{{input.approver}}</td></tr>
    <tr><th>금액</th><td>{{input.amount | won}}</td></tr>
    <tr><th>사유</th><td>{{input.reason | nl2br}}</td></tr>
    <tr><th>증빙</th><td>{{input.evidence}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 결재 흐름은 6주차에 결재선과 연결합니다.</p>
</div>
$tpl$, $tpl$[{"key":"department","label":"부서","type":"text","required":true},{"key":"approver","label":"결재권자","type":"text","required":false},{"key":"amount","label":"금액","type":"money","required":true},{"key":"reason","label":"사유","type":"textarea","required":true,"rows":4},{"key":"evidence","label":"증빙","type":"text","required":false}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('facility_inspection', '시설점검표', '시설장비관리', '점검', null, array['admin','manager']::public.app_role[], array['site.name']::text[], 'soon'::public.template_status, 7, '시설점검표 (뼈대). 설비대장·사진 첨부는 5주차에 연결합니다.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">시 설 점 검 표</h1>
  <table class="grid">
    <tr><th>사업장명</th><td>{{site.name}}</td></tr>
    <tr><th>시설명</th><td>{{input.facility}}</td></tr>
    <tr><th>담당자</th><td>{{input.owner}}</td></tr>
    <tr><th>점검항목</th><td>{{input.items | nl2br}}</td></tr>
    <tr><th>결과</th><td>{{input.result | nl2br}}</td></tr>
    <tr><th>조치</th><td>{{input.action | nl2br}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 설비대장·사진 첨부는 5주차에 연결합니다.</p>
</div>
$tpl$, $tpl$[{"key":"facility","label":"시설명","type":"text","required":true},{"key":"owner","label":"담당자","type":"text","required":true},{"key":"items","label":"점검항목","type":"textarea","required":true,"rows":4},{"key":"result","label":"결과","type":"textarea","required":true,"rows":4},{"key":"action","label":"조치","type":"textarea","required":false,"rows":4}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('labor_contract', '근로계약서', '인사급여', '근로', 'labor_contract'::public.sensitive_area, array['admin']::public.app_role[], array['company.legal_name','company.ceo_name','site.address']::text[], 'soon'::public.template_status, 2, '근로계약서 (뼈대). 필수 기재사항은 노무사 검토 후 확정합니다.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">근 로 계 약 서</h1>
  <table class="grid">
    <tr><th>회사명</th><td>{{company.legal_name}}</td></tr>
    <tr><th>대표자</th><td>{{company.ceo_name}}</td></tr>
    <tr><th>사업장 주소</th><td>{{site.full_address}}</td></tr>
    <tr><th>근로자</th><td>{{input.employee.name}}</td></tr>
    <tr><th>계약기간</th><td>{{input.period}}</td></tr>
    <tr><th>업무 내용</th><td>{{input.duties}}</td></tr>
    <tr><th>임금</th><td>{{input.wage | nl2br}}</td></tr>
    <tr><th>근로시간</th><td>{{input.hours}}</td></tr>
    <tr><th>휴일</th><td>{{input.holidays}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 필수 기재사항은 노무사 검토 후 확정합니다.</p>
</div>
$tpl$, $tpl$[{"key":"employee","label":"근로자","type":"employee","required":true,"subject":true},{"key":"period","label":"계약기간","type":"text","required":true},{"key":"duties","label":"업무 내용","type":"text","required":true},{"key":"wage","label":"임금","type":"textarea","required":true,"rows":4},{"key":"hours","label":"근로시간","type":"text","required":true},{"key":"holidays","label":"휴일","type":"text","required":true}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('management_report', '경영보고서', '경영관리', '보고', null, array['admin']::public.app_role[], array['company.legal_name']::text[], 'soon'::public.template_status, 10, '경영보고서 (뼈대). 경영현황 지표는 7주차에 자동으로 채웁니다.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">경 영 보 고 서</h1>
  <table class="grid">
    <tr><th>회사명</th><td>{{company.legal_name}}</td></tr>
    <tr><th>작성부서</th><td>{{input.department}}</td></tr>
    <tr><th>기간</th><td>{{input.period}}</td></tr>
    <tr><th>지표</th><td>{{input.metrics | nl2br}}</td></tr>
    <tr><th>의견</th><td>{{input.opinion | nl2br}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 경영현황 지표는 7주차에 자동으로 채웁니다.</p>
</div>
$tpl$, $tpl$[{"key":"department","label":"작성부서","type":"text","required":true},{"key":"period","label":"기간","type":"text","required":true},{"key":"metrics","label":"지표","type":"textarea","required":true,"rows":4},{"key":"opinion","label":"의견","type":"textarea","required":false,"rows":4}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('official_letter', '공문·내용증명', '총무관리', '공문', null, array['admin']::public.app_role[], array['company.legal_name','company.ceo_name','site.address']::text[], 'ready'::public.template_status, 1, '법인명·대표자·주소·연락처가 자동으로 들어가는 공문과 내용증명')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="letter">
  <header class="letter-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <div class="org">{{company.legal_name}}</div>
    <div class="org-sub">{{site.full_address}} · 전화 {{site.phone}}</div>
  </header>

  {{#if input.kind == "내용증명"}}
  <div class="badge">내 용 증 명</div>
  <table class="parties">
    <tr><th>발신인</th><td>{{company.legal_name}} 대표이사 {{company.ceo_name}}<br>{{site.full_address}}</td></tr>
    <tr><th>수신인</th><td>{{input.recipient}}<br>{{input.recipient_address}}</td></tr>
  </table>
  {{/if}}

  <table class="meta">
    <tr><th>문서번호</th><td>{{doc.no}}</td><th>시행일자</th><td>{{doc.issued_on | date}}</td></tr>
    <tr><th>수&nbsp;&nbsp;&nbsp;&nbsp;신</th><td colspan="3">{{input.recipient}}</td></tr>
    {{#if input.cc}}<tr><th>참&nbsp;&nbsp;&nbsp;&nbsp;조</th><td colspan="3">{{input.cc}}</td></tr>{{/if}}
    <tr><th>제&nbsp;&nbsp;&nbsp;&nbsp;목</th><td colspan="3" class="subject">{{input.subject}}</td></tr>
  </table>

  <div class="body">{{input.body | nl2br}}</div>

  {{#if input.attachments}}
  <div class="attach"><span>붙임</span><div>{{input.attachments | nl2br}}</div></div>
  {{/if}}
  <p class="end">끝.</p>

  <footer class="sender">
    <div class="sender-name">{{company.legal_name}} 대표이사 {{company.ceo_name}}</div>
    {{#if brand.seal_url}}<img class="seal" src="{{brand.seal_url}}" alt="직인">{{else}}<span class="seal-box">(직인)</span>{{/if}}
  </footer>
  <div class="contact">
    {{site.name}} · {{site.full_address}} · 전화 {{site.phone}}{{#if company.email}} · {{company.email}}{{/if}}
  </div>
</div>
$tpl$, $tpl$[{"key":"kind","label":"구분","type":"select","options":["일반 공문","내용증명"],"required":true,"default":"일반 공문"},{"key":"recipient","label":"수신","type":"text","required":true,"placeholder":"예: ○○주식회사 대표이사"},{"key":"recipient_address","label":"수신인 주소 (내용증명)","type":"text","showIf":{"key":"kind","equals":"내용증명"}},{"key":"cc","label":"참조","type":"text"},{"key":"subject","label":"제목","type":"text","required":true,"titleSource":true},{"key":"body","label":"본문","type":"textarea","required":true,"rows":12},{"key":"attachments","label":"붙임 (한 줄에 하나)","type":"textarea","rows":3}]$tpl$::jsonb, $tpl$.letter { display: flex; flex-direction: column; min-height: 100%; }
.letter-head { text-align: center; border-bottom: 2px solid var(--brand); padding-bottom: 6mm; margin-bottom: 6mm; }
.letter-head .logo { height: 14mm; margin-bottom: 2mm; }
.letter-head .org { font-size: 20pt; font-weight: 700; letter-spacing: 0.08em; }
.letter-head .org-sub { font-size: 9pt; color: #555; margin-top: 1.5mm; }
.badge { text-align: center; font-size: 18pt; font-weight: 700; margin: 2mm 0 5mm; letter-spacing: 0.2em; }
.parties, .meta { width: 100%; border-collapse: collapse; margin-bottom: 5mm; font-size: 10.5pt; }
.parties th, .meta th { width: 22mm; text-align: left; font-weight: 700; padding: 1.6mm 2mm 1.6mm 0; vertical-align: top; white-space: nowrap; }
.parties td, .meta td { padding: 1.6mm 2mm; vertical-align: top; }
.parties { border: 1px solid #999; }
.parties th { padding-left: 2mm; background: #f5f5f4; border-right: 1px solid #ccc; }
.parties tr + tr { border-top: 1px solid #ccc; }
.meta { border-top: 1px solid #222; border-bottom: 1px solid #222; }
.meta .subject { font-weight: 700; }
.body { font-size: 11pt; line-height: 1.85; margin: 4mm 0 6mm; min-height: 60mm; }
.attach { display: flex; gap: 4mm; font-size: 10.5pt; }
.attach span { font-weight: 700; white-space: nowrap; }
.end { font-size: 11pt; margin: 3mm 0 0; }
.sender { margin-top: auto; padding-top: 14mm; display: flex; justify-content: center; align-items: center; gap: 6mm; }
.sender-name { font-size: 17pt; font-weight: 700; letter-spacing: 0.06em; }
.seal { width: 22mm; height: 22mm; object-fit: contain; }
.seal-box { font-size: 10pt; color: #888; }
.contact { border-top: 1px solid #222; margin-top: 8mm; padding-top: 2mm; font-size: 8.5pt; color: #444; text-align: center; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('quote_statement', '견적서·거래명세서', '거래처관리', '견적', null, array['admin','manager']::public.app_role[], array['company.legal_name','company.biz_no']::text[], 'soon'::public.template_status, 9, '견적서·거래명세서 (뼈대). 품목 표와 합계·부가세 계산은 6주차에 추가합니다.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">견 적 서</h1>
  <table class="grid">
    <tr><th>상호</th><td>{{company.legal_name}}</td></tr>
    <tr><th>사업자번호</th><td>{{company.biz_no}}</td></tr>
    <tr><th>대표자</th><td>{{company.ceo_name}}</td></tr>
    <tr><th>연락처</th><td>{{site.phone}}</td></tr>
    <tr><th>계좌</th><td>{{bank.bank_name}}</td></tr>
    <tr><th>계좌번호</th><td>{{bank.account_no}}</td></tr>
    <tr><th>거래처</th><td>{{input.partner}}</td></tr>
    <tr><th>품목·수량·단가</th><td>{{input.items | nl2br}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 품목 표와 합계·부가세 계산은 6주차에 추가합니다.</p>
</div>
$tpl$, $tpl$[{"key":"partner","label":"거래처","type":"text","required":true},{"key":"items","label":"품목·수량·단가","type":"textarea","required":true,"rows":4}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('risk_assessment', '위험성평가표', '안전보건관리', '위험', null, array['admin','manager']::public.app_role[], array['site.name']::text[], 'soon'::public.template_status, 6, '위험성평가표 (뼈대). 평가 항목은 현행 고시 확인 후 3주차에 확정합니다.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">위 험 성 평 가 표</h1>
  <table class="grid">
    <tr><th>사업장명</th><td>{{site.name}}</td></tr>
    <tr><th>공정</th><td>{{input.process}}</td></tr>
    <tr><th>담당자</th><td>{{input.owner}}</td></tr>
    <tr><th>유해·위험요인</th><td>{{input.hazard | nl2br}}</td></tr>
    <tr><th>위험수준</th><td>{{input.level}}</td></tr>
    <tr><th>대책</th><td>{{input.measure | nl2br}}</td></tr>
    <tr><th>기한</th><td>{{input.due_on | date}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 평가 항목은 현행 고시 확인 후 3주차에 확정합니다.</p>
</div>
$tpl$, $tpl$[{"key":"process","label":"공정","type":"text","required":true},{"key":"owner","label":"담당자","type":"text","required":true},{"key":"hazard","label":"유해·위험요인","type":"textarea","required":true,"rows":4},{"key":"level","label":"위험수준","type":"text","required":true},{"key":"measure","label":"대책","type":"textarea","required":true,"rows":4},{"key":"due_on","label":"기한","type":"date","required":true}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('tbm_log', 'TBM 일지', '안전보건관리', 'TBM', null, array['admin','manager']::public.app_role[], array['site.name']::text[], 'soon'::public.template_status, 5, 'TBM 일지 (뼈대). 참석자 선택·휴대폰 서명은 3주차에 추가합니다.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">TBM 일지</h1>
  <table class="grid">
    <tr><th>사업장명</th><td>{{site.name}}</td></tr>
    <tr><th>참석대상</th><td>{{input.attendees}}</td></tr>
    <tr><th>작업</th><td>{{input.work}}</td></tr>
    <tr><th>위험요인</th><td>{{input.hazards | nl2br}}</td></tr>
    <tr><th>대책</th><td>{{input.measures | nl2br}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 참석자 선택·휴대폰 서명은 3주차에 추가합니다.</p>
</div>
$tpl$, $tpl$[{"key":"attendees","label":"참석대상","type":"text","required":true},{"key":"work","label":"작업","type":"text","required":true},{"key":"hazards","label":"위험요인","type":"textarea","required":true,"rows":4},{"key":"measures","label":"대책","type":"textarea","required":true,"rows":4}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

with t as (
  insert into public.document_templates (key, name, category, number_prefix, sensitive_area, issue_roles, required_context, status, sort, description)
  values ('training_log', '교육일지', '교육관리', '교육', null, array['admin','manager']::public.app_role[], array['site.name']::text[], 'soon'::public.template_status, 4, '교육일지 (뼈대). 부서·교육대상은 4주차에 직원 데이터에서 선택하도록 바뀝니다. 서명은 3~4주차.')
  on conflict (key) do nothing
  returning id
)
insert into public.template_versions (template_id, version, body_html, fields_schema, print_css, published_at)
select id, 1, $tpl$<div class="skeleton">
  <header class="sk-head">
    {{#if brand.logo_url}}<img class="logo" src="{{brand.logo_url}}" alt="">{{/if}}
    <span class="org">{{company.legal_name}}</span>
    <span class="no">{{doc.no}}</span>
  </header>
  <h1 class="sk-title">교 육 일 지</h1>
  <table class="grid">
    <tr><th>사업장명</th><td>{{site.name}}</td></tr>
    <tr><th>부서</th><td>{{input.department}}</td></tr>
    <tr><th>교육대상</th><td>{{input.target}}</td></tr>
    <tr><th>일시</th><td>{{input.held_at}}</td></tr>
    <tr><th>과정</th><td>{{input.course}}</td></tr>
    <tr><th>강사</th><td>{{input.instructor}}</td></tr>
    <tr><th>내용</th><td>{{input.content | nl2br}}</td></tr>
    <tr><th>작성일</th><td>{{doc.issued_on | date}}</td></tr>
  </table>
  <p class="sk-note">준비중 양식(뼈대)입니다. 부서·교육대상은 4주차에 직원 데이터에서 선택하도록 바뀝니다. 서명은 3~4주차.</p>
</div>
$tpl$, $tpl$[{"key":"department","label":"부서","type":"text","required":false},{"key":"target","label":"교육대상","type":"text","required":true},{"key":"held_at","label":"일시","type":"text","required":true},{"key":"course","label":"과정","type":"text","required":true},{"key":"instructor","label":"강사","type":"text","required":true},{"key":"content","label":"내용","type":"textarea","required":true,"rows":4}]$tpl$::jsonb, $tpl$.sk-head { display:flex; align-items:center; gap:4mm; border-bottom:2px solid var(--brand); padding-bottom:3mm; }
.sk-head .logo { height: 10mm; }
.sk-head .org { font-weight:700; font-size:12pt; }
.sk-head .no { margin-left:auto; font-size:9pt; color:#555; }
.sk-title { text-align:center; font-size:22pt; letter-spacing:0.2em; margin:12mm 0 8mm; }
.grid { width:100%; border-collapse:collapse; font-size:10.5pt; }
.grid th, .grid td { border:1px solid #333; padding:3mm; vertical-align:top; }
.grid th { width:34mm; background:#f5f5f4; text-align:center; }
.sk-note { margin-top:8mm; font-size:9pt; color:#888; }
$tpl$, now() from t;

