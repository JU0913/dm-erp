# CLAUDE.md — 디엠공업사 사내 ERP

주식회사 디엠공업사(서초정비사업소)의 사내 ERP 웹앱이다. 상세 설계는 `docs/PLAN.md`를 따른다.
이 파일은 매 작업 전에 지켜야 할 규칙만 요약한다.

## 작업 방식
- 핵심 기능부터 만들고 메뉴를 모듈 단위로 늘린다. 한 주차씩 끝내고 사용자 확인을 받는다.
- 모르는 업무 규칙(법정 주기, 양식 필수 항목, 결재 흐름)은 지어내지 말고 질문한다.
- 법령·고시·외부 API는 최신 공식 문서를 확인하고, 확정 전에 사용자 승인을 받는다.
- 참고 영상('윤비서')과 `docs/reference/` 캡처는 **레이아웃만** 참고한다. 이름·로고·문구는 새로 만든다.
- Next.js 코드를 쓰기 전에 `node_modules/next/dist/docs/`의 해당 가이드를 먼저 읽는다(AGENTS.md).

## 역할 분담
- 웹 ERP: 기준 데이터, 업무 기록, 양식 발행, 권한
- Google Drive: 파일 보관·공유 / Slack: 알림·소통·자연어 명령
- AI 에이전트: 분석·초안·보고·팔로업
- 후속 단계: 녹음, 명함 OCR, 세금계산서
- **만들지 않음**: 은행 입금 푸시 알림 연동(입금 상태는 수기 변경), 급여·퇴직금 계산(결과 파일만 보관)

## 회사 데이터
- 초기 데이터는 `docs/PLAN.md` §1의 값만 넣는다.
- 대표자, 사업자번호, 상세주소, 전화, 계좌, 부서, 결재권자는 **빈칸**으로 둔다. 값을 지어내지 않는다.
- 개발·테스트 데이터는 가상 데이터만 쓴다(직원, 거래처, 금액 등). 실제 개인정보를 커밋하지 않는다.

## 데이터 규칙
- `company_profiles`, `brand_assets`, `bank_accounts`는 `effective_from`으로 이력을 쌓는다. 덮어쓰지 않는다.
- 발행일 기준 유효 행 = `effective_from <= 발행일` 중 가장 최근 행.
- `sites`는 여러 개, 상태는 `이전 / 운영 / 예정`.
- `documents`는 발행 시 회사·사업장·로고·계좌·입력값을 `snapshot`(JSON)으로 고정한다.
- 발행한 문서는 수정하지 않는다. 고치려면 개정본(새 행, `revision_of_id`)을 만든다.
- 문서번호는 DB에서 잠금으로 중복 없이 자동 부여한다.
- 삭제는 soft delete(`deleted_at`). 모든 변경은 `audit_logs`에 기록한다(DB 트리거).
- 모든 업무 테이블 공통 컬럼: `id, site_id, created_by, created_at, updated_at, deleted_at`.

## 기술
- Next.js(App Router) + TypeScript(strict) + Tailwind + shadcn/ui
- Supabase(PostgreSQL, Auth, Storage, RLS). 스키마 변경은 `supabase/migrations/`의 SQL 마이그레이션으로만.
- 로그인: Google Workspace OAuth, 없으면 이메일 로그인으로 대체 가능하게.
- 한국어 UI, 시간대 `Asia/Seoul`, 날짜는 `date` 타입(발행일·시행일), 시각은 `timestamptz`.
- A4 인쇄 CSS와 PDF 생성 지원. 한글 폰트는 파일로 포함(Pretendard 또는 Noto Sans KR).

## 디자인
- 오렌지 주색, 밝은 배경, 둥근 카드, 접이식 사이드바, 모바일 우선(360px 폭에서 깨지지 않게).
- 미구현 메뉴는 사이드바에 보이되 "준비중" 표시.
- 화면 구조: 왼쪽 메뉴바(대분류 → 하위메뉴) + 본문. 목록 화면은 "목록 + 오른쪽 상세 패널", 모바일에서는 상세를 전체 화면으로 연다.

## 권한과 보안
- 역할: `admin`(대표/관리자), `manager`(부서담당), `staff`(직원).
- 권한은 화면에서 숨기는 것으로 끝내지 않는다. **서버(Server Action/Route)와 DB(RLS) 양쪽에서 차단**한다.
- 민감 영역(급여, 근로계약, 건강진단, 산업재해, 소송)은 `sensitive_grants`에 지정된 사람만 조회.
- 주민등록번호는 저장하지 않는다(컬럼도 만들지 않는다). 입력값에서도 걸러낸다.
- 직원 급여·계좌는 관리자라도 `payroll` 지정을 받아야 조회한다. 변경 기록(audit_logs)과 로그에도 새지 않게 한다.
- 키·비밀값은 환경변수에만. `.env*`는 커밋하지 않는다. `service_role` 키는 서버 코드에서만.
- 삭제, 외부 발송(메일·Slack 외부 채널), 계산서 발행은 사람이 확인 버튼을 누른 뒤 실행.

## 완료 확인
- 기능마다 확인 순서를 남긴다. 1주차 완료 기준은 `docs/PLAN.md` §7.
- 커밋 전에 `npm run lint`, `npm run typecheck`, `npm test`를 통과시킨다.
