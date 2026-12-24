# 디엠공업사 사내 ERP 설계 (1주차 착수안)

작성일 2026-12-10 · 상태: **승인 (2026-12-22)** · 레이아웃 기준 확정 (2026-12-22)

1주차에는 로그인·권한·사이드바, 회사정보(이력 관리), 양식 엔진을 만든다.
재직증명서와 공문 2종을 완성하고 나머지 8종은 뼈대만 등록한다.

참고: 영상(https://youtu.be/CVmbidt-3ro)은 이 개발 환경에서 재생할 수 없고 `docs/reference/` 캡처는 아직 없다.
그래서 레이아웃은 아래 설명대로 새로 설계했다. 캡처를 넣어 주면 1주차 화면 작업 전에 맞춰 보겠다.

---

## 1. 초기 데이터

| 항목 | 값 |
| --- | --- |
| 법인명 | 주식회사 디엠공업사 |
| 사업소명 | 서초정비사업소 |
| 영문명(가칭) | DM AUTO INDUSTRY |
| 변경 예정 상호 | 디엠오토컴플렉스 (시행일 미정 → 행 미생성, 시행일 확정 시 추가) |
| 법인 형태 / 개업 | 주식회사 / 2011년 |
| 자본금 | 50,000,000원 |
| 업태 / 종목 | 서비스업 등 / 자동차정비업 등 |
| 연매출 | 20억원 이상 (참고 정보, 양식에 쓰지 않음) |
| 브랜드 컬러 | 오렌지 / 로고: 변경 예정(임시 문자 로고) |
| 대표자, 사업자번호, 상세주소, 전화, 계좌, 부서, 결재권자 | **빈칸** |

사업장(`sites`):

| 이름 | 주소 | 상태 | 비고 |
| --- | --- | --- | --- |
| 성수 사업장 | 서울특별시 성동구 성수동 (상세 빈칸) | 이전 | closed_on 2026-06 (일자 빈칸) |
| 서초정비사업소 | 서울특별시 서초구 양재동 (상세 빈칸) | 운영 | opened_on 2026-06 (일자 빈칸) |
| 방배 신축장 | 서울특별시 서초구 방배동 남태령 인근 | 예정 | 개설 시 `운영`으로 변경 |

개발용 데모 데이터(가상): 직원 5명, 부서 3개, 그리고 완료 기준 확인용으로 `디엠오토컴플렉스` 가상 시행일 행 1개.
법인정보·브랜드 첫 행의 시행일은 2011-01-01로 둔다(개업 연도의 첫날, 실제 개업일 아님).
일자를 모르는 개설일·폐쇄일은 비우고 메모에 적는다.
데모 데이터는 `supabase/seed.dev.sql`에만 두고 운영 DB에는 넣지 않는다.

---

## 2. 화면

### 2.1 레이아웃
- **데스크톱(≥1024px)**: 왼쪽 접이식 사이드바(펼침 260px / 접힘 64px 아이콘만), 상단 바(사업장 선택, 검색, 알림, 사용자 메뉴), 본문 영역.
- **목록 화면 기준 (확정 2026-12-22)**: 왼쪽 메뉴바 | 가운데 목록 | 오른쪽 상세 패널.
  - 문서보관함: 상단 요약 카드(누적 발행, 이번 달 발행, 개정 대기 등), 가운데 발행 문서 표(검색·양식·기간·사업장·상태 필터). 행을 누르면 오른쪽에 상세 패널이 열린다.
  - 상세 패널: 기본정보, 발행 번호와 상태, PDF 미리보기, 실행 버튼(PDF 다운로드, 개정본 만들기, 인쇄; 폐기 처리는 admin만).
  - 문서 작성: 왼쪽에 입력 항목, 오른쪽에 A4 미리보기. 상단에서 사업장과 발행일을 고른다.
- **모바일(<1024px)**: 상단 바 + 햄버거로 여는 서랍형 사이드바, 하단 탭(홈·할 일·일정·문서보관함). 목록이 기본 화면이고, 항목을 누르면 상세가 전체 화면으로 열린다.
- 상단 사업장 선택값이 새 기록의 기본 `site_id`가 된다.
- 색: 테라코타 `#B8501F`, 배경 아이보리 `#F5F2ED`, 흰 카드(2026-12-23 변경, §2.2).

### 2.2 사이드바와 화면 구조
(2026-12-23 사용자 '개편 요청'으로 다시 정함. 메뉴 이름과 순서는 요청받은 그대로다. 정의는 `src/config/menu.ts` 한 곳)
맨 위: 홈, 할 일·일정 · 맨 아래: 문서보관함, AI 비서(준비중), 환경설정

| # | 대분류 | 하위메뉴 |
| --- | --- | --- |
| 01 | 법인·법무관리 | 법인정보·사업장 / 주주·임원·등기 / 정관·주주총회·이사회 / 계약·법률분쟁 / 인허가·증명서 |
| 02 | 인사·노무관리 | 직원명부·인사정보 / 입사·퇴사·근로계약 / 근태·연차·휴가 / 급여·수당·퇴직금 / 4대보험 / 법정의무교육 현황(교육 현황 바로가기) |
| 03 | 재무·회계관리 | 계좌·카드·대출 / 매입·매출·미수금 / 지출·고정비 / 세금·세무신고 / 가지급금·임원보수 / 자금현황·결산 |
| 04 | 자동차정비사업 | 안전보건관리(위험성평가·안전점검·재해·예산·교육·건강) / 환경관리 / 시설·설비·법정검사 / 정비업 인허가 |
| 05 | 거래처·고객관리 | 거래처·담당자·명함 / 보험사·협력업체 / 고객관리 / 영업·고객유입 현황 |
| 06 | 총무·홍보관리 | 비품·소모품 / 주차·차량관리 / 사내공지·업무지원 / 로고·브랜드·홍보물 / 홈페이지·SNS·플레이스 |

- **홈 `/`**: 핵심 숫자, 주요 업무, 법정업무 기한, 받을 서류, 달력, 빠른 등록. 숫자와 눌러서 나오는 목록은 같은 함수(`src/lib/office.ts`의 `pickItems`)에서 나온다.
- **대분류 현황판 `/dept/[id]`**: 대분류를 누르면 열린다. 집계는 `src/lib/dept-data.ts`. 숫자를 따로 저장하지 않는다.
- **공통 관리대장 `/work/[menu]`**: 전용 화면이 없던 메뉴는 모두 표 하나(`work_records`)와 화면 하나를 함께 쓴다. 메뉴마다 다른 칸은 `src/config/registers.ts`에만 적는다. 전용 화면이 필요해지면 그 메뉴만 바꾼다.
- 여러 화면이 든 메뉴는 본문 위의 탭으로 오간다. 예전 주소는 모두 그대로 쓴다.
- 설비는 설비대장에 한 번만 등록하고 `equipment_id`로 잇는다. 점검에서 찾은 위험요인은 `source_id`로 개선조치에 잇는다. 교육은 기존 교육 기록만 쓴다.
- 완료에는 끝낸 날과 근거(종이 서류의 보관 위치 / 첨부 파일 / 직접 확인한 내용)가 있어야 한다. DB도 막는다.
- 민감 메뉴(건강진단·법률분쟁·가지급금)는 DB 함수 `work_area()`로 정하고 지정받은 관리자만 본다. 변경 기록도 같다.
- 법정 주기는 관리대장에 넣지 않았다. 기한은 사용자가 적고, 확인한 규칙만 자동으로 만든다(연차·교육·산재).
- 적던 내용은 그 브라우저 탭의 `sessionStorage`에만 남기고 저장·로그아웃·탭 닫기에 지운다.
- 색은 `src/app/globals.css`의 토큰만 바꾼다: 아이보리 바탕, 흰 카드, 회갈색 글씨, 테라코타 포인트.
- 홈의 핵심 숫자는 오늘 할 일·긴급 업무·이번 달 완료율 셋만 둔다. 주요 업무 표의 기한은 D-Day로 적고 기한 순서로 놓는다(2026-12-24 사용자 요청).
- 메뉴 번호와 위쪽의 현재 경로 표시는 쓰지 않는다(2026-12-24 사용자 요청).
- **한 화면 맞춤**(2026-12-24 사용자 요청): 창이 1280×608 이상이면 페이지가 굴러가지 않는다. 카드가 창을 채우고, 홈과 현황판은 카드에 들어가는 줄까지만 보인다(`fit` 변형, `fitPage`, `globals.css`). 목록과 상세는 각자 칸 안에서만 굴린다. 그보다 작은 창과 휴대폰은 예전처럼 굴린다.
- 메일, 결재, AI 비서는 없다. 화면에 있는 척하지 않고 연결 전이라고 적는다.

- 근태(지각·개인 조퇴·외출·결근·휴일근무)는 연차 표(`leave_entries`)에 함께 적고 연차에서 빼지 않는다.
- 일정은 `tasks.kind = 'event'`. 처리하지 않고 날이 지나면 끝난다.
- 근로계약서·사직서(`employee_papers`)는 `labor_contract`를 지정받은 관리자만 본다. 주민등록번호 때문에 파일은 받지 않고 날짜와 보관 위치만 적는다.
- 정관·등록증(`corp_papers`)은 PDF·사진을 비공개 버킷 `corp`에 올리고 화면에서 바로 보고 인쇄한다. 주민등록번호를 가렸는지 올릴 때 확인받는다.

### 2.3 1주차 화면 목록

| 경로 | 화면 | 내용 | 접근 |
| --- | --- | --- | --- |
| `/login` | 로그인 | Google 로그인, 대체용 이메일 매직링크 | 모두 |
| `/` | 홈 | 오늘 할 일·기한 임박(1주차는 빈 카드), 최근 발행 문서 | 로그인 |
| `/tasks`, `/calendar` | 할 일, 일정 | 1주차는 준비중 | 로그인 |
| `/documents` | 문서보관함 | 목록(가운데) + 상세 패널(오른쪽). 요약 카드, 발행 문서 목록(양식·기간·사업장·상태 필터), PDF 다운로드, 개정 이력 | 권한별 |
| `/documents/new?template=…` | 문서 작성 | 사업장·발행일 선택 → 입력 폼(양식 스키마로 자동 생성) → 실시간 미리보기 | 권한별 |
| `/documents/[id]` | 문서 상세 | 고정된 snapshot으로 렌더링, 인쇄, PDF, "개정본 만들기" | 권한별 |
| `/corp/profile` | 법인정보 | 현재 유효값 카드 + 시행일별 이력 표, "변경 등록(시행일 지정)" | 조회: 전원 / 수정: admin |
| `/corp/brand` | 로고·브랜드 | 로고 파일·직인(질문 참조)·색, 시행일별 이력 | admin |
| `/corp/bank-accounts` | 계좌 | 용도별 계좌, 시행일별 이력 | admin |
| `/business/sites` | 사업장 | 사업장 목록·상태(이전/운영/예정)·개설/폐쇄일 | 조회: 전원 / 수정: admin |
| `/general/letters` | 공문 | 공문 대장(문서보관함의 공문 필터 화면) | 권한별 |
| `/settings/users` | 사용자·권한 | 사용자 초대, 역할, 부서, 민감 영역 권한 부여 | admin |
| `/settings/templates` | 양식 관리 | 양식 목록, 버전 이력, 본문·필드 편집(새 버전으로 저장) | admin |
| `/settings/audit` | 변경 기록 | audit_logs 조회(대상·사람·기간 필터) | admin |

### 2.4 문서 작성 흐름
1. 양식 선택 → 사업장(기본: 상단 선택값)과 발행일(기본: 오늘) 선택
2. 서버가 발행일 기준 유효한 회사정보·로고·계좌와 선택 사업장 정보를 찾아 자리표시자를 채운다
3. 사용자는 입력 항목만 채운다. 오른쪽(모바일은 탭)에 A4 미리보기가 즉시 갱신된다
4. 빈 필수 회사정보(예: 대표자 빈칸)는 미리보기에 빨간 `[확인 필요]`로 보이고, **발행 버튼이 막힌다**
5. "발행" 확인 대화상자 → 문서번호 부여, snapshot 고정, PDF 생성·보관 → 상세 화면으로 이동
6. 수정이 필요하면 "개정본 만들기": 원본 입력값을 복사해 새 초안을 만들고, 발행 시 원본은 `개정됨` 상태가 된다

---

## 3. ERD

1주차에 만드는 테이블은 실선 박스 전체다. 2주차 이후 테이블(안전·교육·시설·거래처·재무)은 §3.4에 목록만 둔다.

```mermaid
erDiagram
  company_profiles ||--o{ documents : "snapshot 원천"
  brand_assets     ||--o{ documents : "snapshot 원천"
  bank_accounts    ||--o{ documents : "snapshot 원천"
  sites            ||--o{ documents : site_id
  sites            ||--o{ employees : site_id
  departments      ||--o{ employees : department_id
  employees        ||--o| users : employee_id
  users            ||--o{ user_roles : ""
  users            ||--o{ sensitive_grants : ""
  document_templates ||--o{ template_versions : ""
  template_versions  ||--o{ documents : template_version_id
  documents        ||--o{ documents : revision_of_id
  document_templates ||--o{ doc_number_counters : ""
  document_templates ||--o{ approval_lines : doc_type
  users            ||--o{ audit_logs : actor_id
  files            ||--o{ documents : pdf_file_id
  files            ||--o{ brand_assets : logo_file_id
```

### 3.1 공통 규칙
- 모든 업무 테이블: `id uuid pk default gen_random_uuid()`, `site_id uuid null → sites`, `created_by uuid → users`, `created_at timestamptz`, `updated_at timestamptz`, `deleted_at timestamptz null`.
- 회사 단위 테이블(`company_profiles` 등)은 `site_id`가 null이다.
- `updated_at`은 트리거로 갱신, 모든 INSERT/UPDATE/DELETE는 `audit_logs` 트리거로 기록.
- 하드 DELETE는 RLS로 막고 `deleted_at`만 채운다. 목록 조회는 `deleted_at is null` 뷰를 쓴다.

### 3.2 회사·조직

| 테이블 | 주요 컬럼 | 규칙 |
| --- | --- | --- |
| `company_profiles` | legal_name, trade_name, english_name, corp_type, biz_no, corp_reg_no, ceo_name, biz_type, biz_item, capital, founded_year, phone, fax, email, hq_address, **effective_from date** | `effective_from` 유니크(삭제 안 된 행 중). 발행일 기준 최신 행이 유효 |
| `brand_assets` | logo_file_id, seal_file_id, primary_color, **effective_from** | 동일 |
| `bank_accounts` | purpose(대금수령 등), bank_name, account_no, holder, is_default, **effective_from**, ended_on | 용도별로 유효 행 1개 |
| `sites` | name, kind(본점/사업소/공장), address, address_detail, phone, status(`이전`/`운영`/`예정`), opened_on, closed_on, sort | 여러 개 |
| `departments` | name, parent_id, sort | 1주차는 빈 목록 + 데모 |
| `employees`, `employee_private` | name, department(글자), position, duty, hired_on, left_on, user_id / birth, address, phone, note | **구현됨(5단계)**. 기본정보는 관리자와 본인, 개인정보는 관리자만. **주민번호 컬럼 없음** |
| `employee_pay`, `employee_payroll` | effective_from, base_pay, fixed_overtime_pay, other_allowance / 계좌, 퇴직금 정산 여부 | **구현됨(5단계)**. `payroll` 지정을 받은 관리자만. 급여는 적용일 이력. 금액 계산은 하지 않는다 |
| `holidays`, `leave_rules`, `leave_grants`, `leave_entries` | day, name / year, early_leave_days / employee_id, year, regular, monthly, carried, adjustment, note / employee_id, work_date, code | **구현됨(6단계)**. 관리자가 기록하고 직원은 본인 것만 본다. 기록의 audit_logs는 저장 한 번에 한 줄 |
| `tasks` | source_key, employee_id, title, start_on, due_on, status(`open`/`done`/`skipped`), done_on, note | **구현됨(7단계)**. 관리자만 |
| `users` | auth_user_id(→auth.users), employee_id, display_name, email, is_active | Supabase Auth와 1:1 |
| `user_roles` | user_id, role(`admin`/`manager`/`staff`), department_id(부서담당 범위) | |
| `profiles`, `allowed_emails` | email, display_name, role / 초대 명단 | **구현됨(2단계)**. 위 `users`·`user_roles`를 `profiles` 하나로 합쳤다. 부서 범위는 `departments`를 만들 때 추가 |
| `sensitive_grants` | user_id, area(`payroll`/`labor_contract`/`health_check`/`accident`/`litigation`), granted_by | 민감 영역 조회 권한 |
| `approval_lines` | doc_type(템플릿 key), step, approver_user_id | 1주차는 테이블만, 6주차 결재에서 사용 |

### 3.3 문서

| 테이블 | 주요 컬럼 | 규칙 |
| --- | --- | --- |
| `document_templates` | key(`employment_cert` 등), name, category, number_prefix, sensitive_area, is_active | 양식 10종 |
| `template_versions` | template_id, version, body_html, fields_schema(json), print_css, published_at | **발행 후 불변**. 수정 = 새 버전 |
| `documents` | doc_no, template_version_id, site_id, issued_on, title, status(`draft`/`issued`/`superseded`/`void`), input(json), snapshot(json), pdf_file_id, revision_of_id, revision_no, subject_employee_id | 아래 참조 |
| `doc_number_counters` | template_id, year, last_seq | `SELECT … FOR UPDATE`로 증가 |
| `files` | storage_bucket, storage_path, mime, size, sha256, drive_file_id(8주차) | Supabase Storage, 이후 Drive 동기화 |
| `audit_logs` | actor_id, table_name, row_id, action(insert/update/delete/issue/print), before(json), after(json), at | 수정·삭제 불가 |

`documents` 규칙:
- `draft`일 때만 `input` 수정 가능. `issued` 이후 `input`·`snapshot`·`doc_no`·`pdf_file_id`는 DB 트리거로 변경 차단.
- 발행은 DB 함수 `issue_document(doc_id)` 하나로 처리한다: 유효 회사정보 조회 → snapshot 작성 → 번호 부여 → 상태 변경을 한 트랜잭션에서.
- `snapshot` 구조: `{ company:{…}, brand:{logo_url, seal_url, color}, bank:{…}, site:{…}, input:{…}, template:{key, version}, issued_on }`. 로고·직인 파일은 경로만이 아니라 **발행 시점 파일 id**를 담고, 그 파일은 지우지 않는다.
- 문서번호 기본안: `{접두어}-{연도}-{4자리 일련번호}` 예 `재직-2026-0001`, `공문-2026-0001`. 개정본은 원번호 + `-R1`. (§8 질문 1)

### 3.4 2주차 이후 테이블(이번에는 만들지 않음)
`partners, contacts, business_cards, contracts` · `tbm_meetings, risk_assessments, risk_items` · `training_courses, training_targets, training_sessions` · `facilities, inspections` · `quotes, quote_items, sales, purchases, expenses` · `tasks, events, due_items`.

---

## 4. 양식 엔진

- **템플릿**: HTML + 자리표시자 `{{company.legal_name}}`, `{{site.address}}`, `{{input.purpose}}`, `{{doc.no}}`, `{{doc.issued_on | date}}`. 렌더러는 값을 항상 HTML 이스케이프하고, 허용된 경로·필터(`date`, `won`, `number`)만 쓴다(임의 코드 실행 없음).
- **필드 스키마**(`fields_schema`): 입력 항목 정의 → 폼 자동 생성.
  `{ key, label, type: text|textarea|date|number|money|employee|select, required, source? }`
  `type: employee`는 직원을 고르면 성명·부서·직위·입사일을 자동 채운다.
- **회사정보 자리표시자 목록**은 코드에 고정(`src/lib/doc-engine/context.ts`)하고, 템플릿이 모르는 자리표시자를 쓰면 저장 시 오류를 낸다.
- **미리보기**: 서버에서 같은 렌더러로 HTML을 만들어 A4 프레임(210×297mm, 화면에서는 폭에 맞춰 축소)에 보여준다. 미리보기와 PDF가 같은 렌더러를 쓰므로 결과가 같다.
- **PDF**: 발행 시 서버에서 headless Chromium(Playwright)으로 A4 PDF를 만들어 Storage에 저장한다. 한글 폰트는 저장소에 포함한다. 브라우저 인쇄(`@page A4`)도 함께 지원. 배포 대상에 따라 방식이 바뀔 수 있다(§8 질문 4).

### 양식 10종

| # | key | 양식 | 자동 반영 | 작성 시 입력 | 1주차 |
| --- | --- | --- | --- | --- | --- |
| 1 | `official_letter` | 공문·내용증명 | 법인명, 대표자, 주소, 연락처, 로고 | 수신, 참조, 제목, 본문, 붙임, 내용증명 여부 | **완성** |
| 2 | `labor_contract` | 근로계약서 | 회사명, 대표자, 사업장 주소 | 직원, 기간, 업무, 임금, 근로시간, 휴일 | 뼈대 (노무 검토 필요) |
| 3 | `employment_cert` | 재직·경력증명서 | 법인명, 사업자번호, 대표자, 주소, 직인 | 직원, 증명 종류(재직/경력), 용도, 근무기간, 제출처 | **완성** |
| 4 | `training_log` | 교육일지 | 사업장명, 부서, 교육대상 | 일시, 과정, 강사, 내용, 서명 | 구현(교육 기록에서 채움) |
| 5 | `tbm_log` | TBM 일지 | 사업장명, 참석대상 | 작업, 위험요인, 대책, 서명 | 뼈대 |
| 6 | `risk_assessment` | 위험성평가표 | 사업장명, 공정, 담당자 | 유해·위험요인, 위험수준, 대책, 기한 | 뼈대 |
| 7 | `facility_inspection` | 시설점검표 | 사업장명, 시설명, 담당자 | 점검항목, 결과, 사진, 조치 | 뼈대 |
| 8 | `expense_request` | 지출결의서 | 법인명, 부서, 결재권자 | 금액, 사유, 증빙 | 뼈대 |
| 9 | `quote_statement` | 견적서·거래명세서 | 사업자정보, 연락처, 계좌정보 | 거래처, 품목, 수량, 단가 | 뼈대 |
| 10 | `management_report` | 경영보고서 | 회사명, 로고, 작성부서 | 기간, 지표, 의견 | 뼈대 |

**4단계에서 추가·변경 (2026-12-22, 사용자 요청)**
- 완성한 양식 7종: 공문, 재직증명서, 퇴직증명서, 위임장, 사용인감계, 확인서, 주주명부. 재직증명서는 회사가 쓰던 한글 양식의 배치를 따른다.
- 위임장·사용인감계·주주명부는 관리자 전용. 사용인감계의 인감 두 칸은 실제 도장을 찍도록 비워 둔다.
- 주민등록번호는 저장하지 않으므로 증명서에는 생년월일을 쓴다.
- 이후 추가: 연차휴가 대체사용 합의서, 연차 사용촉진 통지서(1·2차), 주차증 발급 신청서. 직원 정보와 함께 만든다.
- 5단계: 재직·퇴직증명서와 위임장에서 직원을 고르면 자동으로 채운다. 재직·퇴직증명서의 생년월일과 주소는 필수.
- 환경기술인 임명장(`env_appointment`, 관리자 전용): 회사 보관용이며 관청 신고서와는 따로다. 맡는 일은 고칠 수 있는 기본 문구로 채운다.
- 양식의 회사 이름은 `{{company.legal_name | corp}}`로 `(주)디엠공업사`처럼 줄여 쓰고, 사업장 이름은 넣지 않는다(사용자 요청). 법인정보에는 등기 상호를 둔다. 새 양식도 같게 한다.
- 양식 관리 화면은 다음 단계에서 만든다.

뼈대 = 템플릿 행·자리표시자·필드 스키마는 등록하되 문서보관함에서 "준비중"으로 숨김. 부서·공정·담당자·시설명·결재권자는 해당 데이터가 생기는 주차에 선택 목록으로 연결.

---

## 5. 권한표

역할: **A** = admin(대표/관리자), **M** = manager(부서담당), **S** = staff(직원). ✔ 가능, ✖ 불가, △ 조건부.

| 대상 | 조회 | 생성·수정 | 삭제(soft) | 비고 |
| --- | --- | --- | --- | --- |
| 법인정보·로고·계좌 | A M S ✔ (계좌번호는 A M) | A | A | 변경은 새 시행일 행 추가 |
| 사업장 | A M S ✔ | A | A | |
| 부서·직원 기본정보 | A ✔, M △ 자기 부서, S △ 본인 | A | A | 연락처는 A M만 |
| 사용자·역할·민감권한 | A | A | A | 자기 자신의 admin 해제 불가(마지막 admin 보호) |
| 양식 관리(템플릿) | A M S ✔ | A | A | 새 버전만 생성 |
| 문서 초안 | 작성자, A | 작성자, A | 작성자, A | |
| 발행 문서(일반) | A ✔, M △ 자기 부서·사업장, S △ 본인 작성·본인 대상 | 발행: A M (공문은 A만, 질문 5) | ✖ (폐기 처리만 A) | 개정본은 발행 권한자 |
| 재직·경력증명서 | A, 대상 본인, M △ 자기 부서 | 발행: A | ✖ | |
| 민감 영역 문서(근로계약 등) | `sensitive_grants` 보유자 + A(대표) | 동일 | ✖ | 질문 6 |
| 변경 기록(audit) | A | ✖(시스템만) | ✖ | |

구현: Supabase RLS 정책 + Postgres 함수 `has_role()`, `has_grant(area)`, `in_my_department(dept_id)`.
서버 액션은 RLS가 적용된 사용자 세션 클라이언트로만 DB에 접근하고, `service_role`은 PDF 저장·감사 등 시스템 작업에만 쓴다.
권한 테스트: 역할별 가상 사용자 3명으로 RLS를 SQL 테스트(pgTAP 또는 스크립트)로 검증한다.

---

## 6. 구조와 개발 환경

```
src/
  app/(auth)/login  app/(app)/…   # 화면
  config/menu.ts                   # 사이드바 정의
  lib/doc-engine/                  # 렌더러, 컨텍스트, 스키마, PDF
  lib/supabase/                    # server/client/admin 클라이언트
  components/ui/                   # shadcn/ui
supabase/migrations/               # 스키마·RLS·트리거·함수
supabase/migrations/*_initial_data # 운영 초기 데이터(§1 값만). 기존 DB에도 적용되도록 마이그레이션으로 넣는다
supabase/seed.dev.sql              # 가상 데모 데이터
templates/                         # 양식 HTML·스키마 원본(시드로 등록)
docs/PLAN.md  CLAUDE.md
```

- 로컬: Supabase CLI(Docker)로 DB·Auth·Storage를 띄운다. 이 환경에 Docker가 있어 로컬 개발·테스트는 가능하다.
- 테스트: Vitest(렌더러·유효 행 선택·번호 부여), Playwright(완료 기준 4개 시나리오, 모바일 360px 포함).
- 시간대: DB `timezone = 'Asia/Seoul'`, 발행일은 `date`로 저장해 날짜 경계 오류를 막는다.

---

## 7. 1주차 순서와 완료 기준

1. 이 문서와 CLAUDE.md 승인 ← **완료 (2026-12-22)**
2. 프로젝트 생성, Supabase 로컬, 로그인, 역할·RLS, 사이드바(준비중 포함), 모바일 레이아웃
3. 법인정보·로고·계좌·사업장 화면(시행일 이력)과 초기 데이터
4. 양식 엔진: 템플릿·자리표시자·미리보기·발행·snapshot·PDF·개정본·문서번호
5. 10종 뼈대 등록, 재직·경력증명서와 공문 완성

완료 기준과 확인 방법(Playwright로 자동화하고, 사용자 확인 순서로도 정리):

| 기준 | 확인 방법 |
| --- | --- |
| 상호 변경 시행일 전후 발행일을 고르면 미리보기 상호가 다르다 | 데모 시행일 행 추가 → 재직증명서 작성에서 발행일을 시행일 전날/당일로 바꿔 상호 확인 |
| 상호를 바꿔도 이미 발행한 문서는 그대로다 | 문서 발행 → 법인정보에 새 시행일 행 추가 → 기존 문서 상세·PDF의 상호 확인 |
| 사업장을 바꾸면 주소가 바뀐다 | 작성 화면에서 사업장 선택 변경 → 미리보기 주소 확인 |
| 휴대폰 화면에서 깨지지 않는다 | 360×800, 390×844에서 사이드바·작성·미리보기 스크린샷 확인 |

---

### 연차 (6단계, 2026-12-22 사용자 결정)
- 근거는 회사의 2027 연차관리대장이다. 월요일 시작, 첫 월요일이 있는 주가 1주차. 1~3주차 금요일 전원 2시간 조기퇴근, 4주차는 월·화에 나누고 달마다 요일을 바꾼다(공휴일이면 다음 평일). 5주차는 없다.
- 기호: 조(조기퇴근) 연 반 공(공가·경조) 결. 출근은 저장하지 않는다.
- 조기퇴근 1회 차감은 **0일(횟수만 기록)** 이 기본이다. 고용노동부는 제62조 연차 대체를 1일 단위로 해석한다(임금근로시간과-2819, 2021.12.11.). 노무사 확인 뒤 화면에서 0.25일로 바꿀 수 있다.
- 부여 일수는 회계연도 기준 계산값을 보여주고 사람이 확정한다. 전년도 입사자는 15일 × 재직일수 ÷ 그해 일수를 0.5일 단위로 올린다. 월차는 매달 개근을 가정한다. 80% 미만 출근은 자동으로 판단하지 않는다.
- 직위가 '대표'로 시작하면 연차 계산에서 뺀다. 직원마다 바꿀 수 있다.
- 연차를 다 쓴 직원도 쉬게 하고 기록한다. 유급이며, 모자란 만큼은 '모자람'으로 보여주고 다음 해에서 자동으로 빼지 않는다.
- 남은 연차는 사용촉진제도로 안내한다. 통지서 4종(연차·월차 × 1차 촉구·2차 지정)은 `documents` 양식이고, 할 일에서 열면 직원·일수·기한이 채워진다(`documents.source_key`). 발행은 사람이 한다.
- 안 쓴 연차(부여 − 사용)가 0일인 직원은 할 일에서 뺀다. 앞으로 쓸 계획은 쓴 것으로 세지 않는다. 1차를 받은 직원은 10일 동안 '사용 계획서 확인'이 나오고, 모두 냈으면 2차에서 뺀다. 안 냈거나 일부만 냈으면 회사가 날짜를 정해 2차로 통보한다.
- 직접 적은 할 일은 만들어진 메뉴나 양식에 연결할 수 있다(`tasks.link`).
- 남은 연차는 **실제로 남은 일수**와 **계획대로 쓰면 연말에 남을 일수**를 나눠 보여준다. 2026년 입사자는 2026년에 쓴 월차(`prior_used`)를 직접 적고, 적기 전에는 촉구 대상에서 빼지 않는다.
- **대체합의서**(선임서·계획표 포함)와 **월별 확인서**는 월별 기록에서 연다. 값을 채워 주고 발행은 사람이 한다. 합의서 문구는 회사 양식 그대로이며 조기퇴근 조항은 고칠 수 있다.
- 월별 확인서 서명은 매달 `/tasks`에 자동으로 나온다. 다음 달 첫 평일에 시작해 5일까지(쉬는 날이면 앞 평일). key는 `confirm:YYYY-MM`.
- 전체 검색: 메뉴와 관련 낱말(`src/config/search.ts`)은 화면에서, 직원·문서·할 일은 `/api/search`에서 RLS 권한으로 찾는다. 새 화면을 만들면 관련 낱말을 추가한다.
- 쓴 연차는 먼저 끝나는 것(이월·월차)부터 뺀다. 1년이 되는 날이 지난 월차는 남은 연차에서 뺀다.
- 촉구 기한(월차 4번, 연차 2번)은 입사일로 계산해 `/tasks`에 보여주고, 직원이 받은 날을 기록한다. 계산값은 저장하지 않고 처리 결과만 `tasks`에 남긴다. 모든 일은 시작일과 마감일이 있고, 시작한 일은 3일 안에 마감인 것 → 위험도(높음·보통·낮음, 늦었을 때의 피해) → 마감이 가까운 것 순서로 보여준다. 촉구서와 지정 통보서는 위험도 높음. 통지서의 시작일은 **줄 수 있는 첫 평일**이다. 2차는 회신 기한(10일)이 지난 첫 평일. 주말·공휴일이면 마감은 앞 평일.

### 교육관리
- 교육 종류와 법정 시간은 `training_courses`에 둔다(2026-12-23 법령 확인). 시간·근거를 고칠 때는 마이그레이션으로만 바꾸고, 화면에서는 할 달과 사용 여부만 바꾼다.
- 직원별 구분은 `training_targets`. 근무 구분은 직원 등록·수정·엑셀에서도 적고 같은 값을 쓴다(`save_employees`). 구분 전인 직원은 빠뜨리지 않도록 현장직·모든 교육 대상으로 센다. 대표는 안전보건교육에서 빼고 성희롱·장애인 교육에는 넣는다.
- 근로자 정기교육은 반기에 현장직 12시간, 사무직 6시간. 매달 현장직 2시간·사무직 1시간으로 나눠 할 일에 나온다. 관리감독자는 지정일부터 1년마다 16시간.
- 교육 한 번이 `training_sessions` 한 줄이다. 참석자는 그때의 이름과 받은 시간을 함께 남긴다. `예정`은 이수로 세지 않는다. 하루 10시간을 넘거나 시작·끝 시각보다 긴 시간은 막는다.
- 할 일(`training:<교육>:<기간>`)은 교육을 실시함으로 기록하면 저절로 사라진다. 2027년부터 만든다. 그 전 기록은 엑셀 통합관리 파일에 있다.
- 환경기술인 교육은 임명일(`env_on`)부터 1년 안, 그 뒤 마지막 교육일부터 3년마다. 여섯 달 전부터 할 일에 나온다.
- 일정마다 날짜·시간·방법·장소·강사·내용을 `training_plans`에 정해 두면 교육 기록과 교육일지, 연간 계획서에 그대로 들어간다. 매달 하는 교육은 남은 달에 한꺼번에 넣거나 한 달을 건너뛸 수 있고, 반기 합계가 법정 시간보다 모자라면 알려준다.
- `/training/plan`은 한 해 일정을 열두 달로 보여주고, 연간 교육계획서(`training_plan`)를 채운다. 결재 칸은 사용자가 준 양식의 담당자·대리·과장·사장이다.
- 산업재해(`accidents`, `/safety/accidents`)는 `accident`를 지정받은 관리자만 본다. 불승인을 뺀 건수를 `accident_years()`로 교육 대상·기준에 넘기고, 기록이 있으면 다음 해 감면을 DB 트리거로 막는다. 조사표 제출 기한(1개월)은 할 일에 나온다. 전년도 산재 기록이 없으면 1월에 산재 현황을 조회하고 감면을 켜라는 할 일이 나온다(자동으로 켜지는 않는다).
- 정기 안전보건교육은 전년도 무재해를 확인하고 증빙(조회한 날, 보관 위치)을 적은 해만 절반으로 센다(`training_years`). 녹화 온라인 강의는 관리감독자 50%, 특별교육 33%까지만 인정한다(`online_percent`).
- 화면별 지켜야 할 점은 `src/config/rules.ts`에 둔다. 공식 자료로 확인한 것만 적고 확인한 날을 남긴다. 새 메뉴를 만들 때 함께 추가한다.
- 특별교육 16시간 분할 이수 추적은 아직 없다.

### 운영 방식 (2026-12-22 사용자 결정)
당분간 한 사람이 PC 한 대에서 로컬로 쓴다. 클라우드 배포는 나중에 다시 검토한다.

실제 직원 정보를 넣기 전 조건:
1. `DM_ERP_firewall.bat`을 실행하고, `npm run erp`로 켜서 데이터베이스와 앱이 이 PC에서만 열리는 것을 확인한다.
2. 윈도우 로그인 비밀번호와 화면 잠금을 쓴다. 가능하면 디스크 암호화도 켠다.
3. 하루 한 번 자동으로 만드는 백업 폴더를 PC 밖의 접근 제한된 곳에 복사한다.

다른 사람과 함께 쓰거나 다른 기기에서 쓰게 되면, 배포와 실제 이메일 로그인, 서버 백업을 먼저 갖춘다.

---

## 8. 착수 전 질문

답이 없으면 괄호 안 기본안으로 진행한다.

1. **문서번호 형식**: 기존에 쓰는 공문 번호 체계가 있나요? (기본안: `공문-2026-0001`, 연도마다 1번부터)
2. **직인 이미지**: 재직증명서·공문에 법인 직인 이미지를 찍나요? 찍는다면 누가 발행할 수 있나요? (기본안: 직인 칸만 두고, 이미지가 등록되면 admin 발행 시에만 찍음)
3. **로그인**: 회사가 Google Workspace(회사 도메인 메일)를 쓰나요? 도메인 제한을 걸까요? (기본안: Google 로그인 + 이메일 매직링크, 관리자가 초대한 사람만 가입)
4. **배포 위치**: Vercel + Supabase 클라우드를 쓸 예정인가요, 사내 서버인가요? PDF 생성 방식이 달라집니다. (기본안: Vercel + Supabase. 1주차는 로컬에서만 동작 확인)
5. **발행 권한**: 공문을 부서담당도 발행할 수 있나요, 대표/관리자만인가요? 재직증명서는 직원이 직접 신청하는 흐름이 필요한가요? (기본안: 공문·증명서 모두 admin 발행, 신청 흐름은 2주차)
6. **민감 영역**: 대표/관리자는 자동으로 급여·근로계약·건강진단·산재·소송을 볼 수 있나요, 아니면 관리자도 별도 지정이 필요한가요? (기본안: 대표만 자동, 그 외 관리자는 지정)
7. **사업장 기준 주소**: 근로계약서·증명서의 주소는 "본점 주소(법인 기준)"인가요, "근무 사업장 주소"인가요? (기본안: 회사 주소 = 본점, 근무지 = 직원 소속 사업장, 둘 다 자리표시자로 제공)
8. **참고 캡처**: `docs/reference/`에 영상 캡처를 넣어 주실 수 있나요? 없으면 위 레이아웃으로 진행합니다.
