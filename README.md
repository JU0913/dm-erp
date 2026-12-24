# 디엠 ERP

주식회사 디엠공업사 사내 ERP. 설계는 `docs/PLAN.md`, 작업 규칙은 `CLAUDE.md`를 따른다.

## 실행

Node.js 22 이상과 Docker Desktop이 필요하다.

```
npm install
npx supabase start
npm run dev
```

처음 한 번은 `.env.example`을 `.env.local`로 복사하고, `npx supabase status`에 나온 Publishable 키를 넣는다.

- 앱: http://localhost:3000
- 로컬 메일함(로그인 링크): http://127.0.0.1:54324
- 개발용 계정: `admin@example.test`(관리자), `staff@example.test`(직원)

### 매일 쓸 때

처음 한 번 `DM_ERP_firewall.bat`을 더블클릭해 다른 PC의 접속을 윈도우 방화벽으로 막는다. Docker Desktop은 포트를 네트워크 전체에 여는 것이 기본값이고, 로컬 Supabase의 비밀번호와 키는 누구나 아는 값이라 꼭 필요하다.

매일 Docker Desktop을 켜고 `DM_ERP_start.bat`을 더블클릭한다(`npm run erp`와 같다). 데이터베이스와 앱을 켜고, 다른 PC에 열려 있지 않은지 확인하고, 하루 한 번 백업한다.

AI 단추를 쓰려면 Claude Console에서 API 키를 만들고 `DM_ERP_ai_key.bat`을 더블클릭해 붙여 넣는다. 키는 이 PC의 `.env.local`에만 저장된다.

새 버전은 GitHub에서 병합한 뒤 `DM_ERP_update.bat`을 더블클릭해 받는다. 백업, 코드 받기, 설치, 다시 켜기를 차례로 한다. 직접 할 때는 `git pull` 뒤에 `npm install`과 `npx supabase migration up`을 실행한다. 데이터는 유지된다.
`npx supabase db reset`은 로컬 데이터를 모두 지우고 처음부터 다시 만든다.

## 백업

```
npm run backup                                      # backups/날짜-시각 폴더에 데이터와 파일 저장
npm run restore -- backups/날짜-시각 --overwrite    # 지금 데이터를 지우고 백업 시점으로 되돌림
```

백업 폴더에는 회사 정보가 들어 있다. 저장소에 올리지 말고 접근이 제한된 곳에 보관한다.

## NAS

회사 NAS(시놀로지)에 설치하는 방법과 되돌리는 방법은 `docs/NAS.md`에 있다. PC에서 `DM_ERP_nas_package.bat`을 더블클릭하면 NAS로 옮길 폴더가 만들어진다. NAS에서는 메일 링크 대신 비밀번호로 로그인한다.

## 테스트

로컬 Supabase가 켜져 있어야 한다.

```
npm run lint
npm run typecheck
npm test            # 단위 테스트, DB 권한 테스트(롤백되어 데이터를 남기지 않음)
npm run test:e2e    # 브라우저 테스트(NAS용 검사는 건너뜀). 처음 한 번 npx playwright install chromium
```

`test:e2e`는 로컬 DB에 `e2e-…@example.test` 계정, 가상 직원, 2096년 날짜의 폐기 문서, 2098년 연차 기록을 남긴다. 실제 정보가 든 DB에서는 실행하지 않는다.
