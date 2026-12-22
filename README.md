# 디엠 ERP (주식회사 디엠공업사 사내 업무 관리)

Next.js(App Router) + Supabase(PostgreSQL·Auth·Storage·RLS). 설계는 `docs/PLAN.md`, 작업 규칙은 `CLAUDE.md`.

## 1주차 범위

- 로그인(비밀번호 / 메일 링크 / Google Workspace 준비), 역할 3종(대표·관리자, 부서담당, 직원), RLS
- 사이드바 15개 업무 + 홈·할 일·일정·문서함·설정 (미구현 메뉴는 "준비중")
- 법인정보·로고·직인·계좌 (시행일 이력), 사업장 (이전/운영/예정)
- 양식 엔진: 자리표시자 → 미리보기 → 발행(문서번호·snapshot 고정) → PDF → 개정본·폐기
- 양식 10종 등록. 완성: **재직·경력증명서, 공문·내용증명**. 나머지 8종은 뼈대(준비중)
- 사용자·권한, 양식 관리(버전), 변경 기록 화면

## 실행 방법

필요: Node 22, Docker.

```bash
npm install
npm run db:start          # 로컬 Supabase (DB, Auth, Storage, 메일 테스트함)
npx supabase status -o env  # 나온 값으로 .env.local 작성 (아래 표)
npm run db:reset          # 스키마 + 초기 데이터 + 개발용 가상 데이터
npm run build && npm start   # http://127.0.0.1:3000
```

`.env.local` (커밋 금지):

| 이름 | 값 |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | `API_URL` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | `PUBLISHABLE_KEY` |
| `SUPABASE_SECRET_KEY` | `SECRET_KEY` (서버 전용) |
| `DATABASE_URL` | `DB_URL` (DB 테스트용) |
| `NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED` | `false` (Google OAuth 준비 후 `true`) |
| `CHROMIUM_PATH` | PDF 생성용 Chromium 경로 (비우면 Playwright 기본값) |

개발용 계정 (가상, 비밀번호 `devpass1234`): `admin@dm-erp.test`(대표), `manager@dm-erp.test`(정비팀장), `staff@dm-erp.test`(사원).
메일 링크 로그인 메일은 http://127.0.0.1:54324 에서 확인합니다.

## 확인 순서 (1주차 완료 기준)

1. **상호 변경 시행일 전후** — admin 로그인 → 문서함 › 새 문서 › 재직·경력증명서. 발행일을 `2026-12-31` → `2027-01-01`로 바꾸면 미리보기 회사명이 `주식회사 디엠공업사` → `주식회사 디엠오토컴플렉스`로 바뀝니다. (2027-01-01은 개발 시드의 가상 시행일)
2. **발행 문서는 그대로** — 직원·용도를 넣고 발행 → 법인정보 › 변경 등록에서 시행일 `2026-12-10`, 법인명을 다른 값으로 저장 → 새 미리보기는 바뀐 이름, 발행한 문서와 그 PDF는 원래 이름 그대로.
3. **사업장을 바꾸면 주소가 바뀜** — 공문 작성에서 사업장을 서초정비사업소 → 방배 신축장 → 성수 사업장으로 바꾸면 머리말 주소가 바뀝니다.
4. **휴대폰 화면** — 폭 360px·390px에서 메뉴 서랍, 법인정보, 작성(입력/미리보기 탭)이 가로 스크롤 없이 보입니다.

추가로 볼 것: 발행 문서 › 개정본 만들기 → 발행하면 번호에 `-R1`이 붙고 원본은 "개정됨". staff 계정으로는 재직증명서 발행 버튼이 잠기고 설정·계좌 화면이 막힙니다.

## 테스트

```bash
npm run lint
npm run typecheck
npm run db:reset    # DB 테스트는 시드 상태를 기준으로 하므로 먼저 초기화
npm test            # 양식 엔진 단위 테스트 + DB 권한·발행 테스트 (로컬 Supabase 필요)
npm run test:e2e    # 완료 기준 E2E (DB 를 시드 상태로 초기화함)
```

## 구조

```
supabase/migrations/   스키마·RLS·트리거·발행 함수 (issue_document 등)
supabase/seed.sql      운영 초기 데이터 (확인된 값만)
supabase/seed.dev.sql  개발용 가상 데이터
templates/<key>/       양식 원본 → npm run templates:seed 로 seed.templates.sql 생성
src/lib/doc-engine/    렌더러·자리표시자·A4 문서·PDF
src/lib/actions/       서버 액션 (권한 확인 후 사용자 세션으로 DB 접근)
src/config/menu.ts     사이드바 정의
```
