# 시놀로지 NAS에서 ERP 쓰기

DS220+ · DSM 7.0.1 · Docker 20.10.3 · docker-compose 1.28.5에 맞췄다. 회사 내부망에서만 쓴다.

## 구성

| 컨테이너 | 하는 일 | 밖으로 여는 포트 |
| --- | --- | --- |
| web | 접속 창구(Caddy). https로 받고 회사 내부망이 아니면 끊는다 | NAS 주소의 3443 하나 |
| app | ERP 화면과 PDF 만들기 | 없음 |
| db · auth · rest · storage | PC의 로컬 Supabase와 같은 버전의 데이터베이스, 로그인, 조회, 파일 | 없음 |
| jobs | 매일 새벽 2시 30분 자동 백업과 오래된 백업 정리 | 없음 |

모든 것은 새 공유 폴더 하나에만 저장한다. 스크립트는 이름이 `dm-erp`나 `dm-erp-test`인 공유 폴더가 아니면 멈춘다.

| 폴더 | 내용 |
| --- | --- |
| `app` | 프로그램 이미지, 설정, 소스(`source.tar`) |
| `db` / `files` | 데이터베이스 / 첨부파일 |
| `backups` | 자동 백업(30일 전부 + 달마다 첫 백업 1년) |
| `config` | 설치할 때 만든 비밀번호·키·인증서. **백업에서 빠지면 `db` 폴더를 열 수 없다** |
| `transfer` | PC에서 가져온 백업 |
| `report` | 실행 결과, 첫 로그인 비밀번호, 백업 실패 알림 |
| `for-pc` | PC에 등록할 접속 인증서 |

## 테스트 설치

1. **PC에서 폴더 만들기** — `DM_ERP_nas_package.bat`을 두 번 클릭하고 NAS 주소를 적는다. `nas-package` 폴더가 생긴다(약 1.5GB).
2. **NAS에 새 공유 폴더 만들기** — DSM `제어판 → 공유 폴더 → 생성`. 이름은 `dm-erp-test`. 권한은 관리자 계정만 `읽기/쓰기`, 나머지는 모두 `액세스 금지`.
3. **복사** — `nas-package` **안의** 파일과 폴더를 모두 그 공유 폴더에 넣는다.
4. **점검** — DSM `제어판 → 작업 스케줄러 → 생성 → 예약된 작업 → 사용자 정의 스크립트`.
   - 일반: 작업 이름 `ERP 점검`, 사용자 `root`, `활성화됨` 체크 해제
   - 작업 설정: 아래 한 줄
   - 만든 작업을 고르고 `실행`. 결과는 `report/1-check.txt`에 나온다.
   ```
   bash /volume1/dm-erp-test/1-check.sh
   ```
5. **설치** — "설치할 수 있습니다"가 나왔을 때만 같은 방법으로 작업을 하나 더 만들어 실행한다. 결과는 `report/2-install.txt`.
   ```
   bash /volume1/dm-erp-test/2-install.sh
   ```
6. **접속** — `https://NAS주소:3443`. 첫 비밀번호는 `report/first-login.txt`에 있고, 로그인하면 본인 비밀번호로 바꾼다.
   브라우저 경고를 없애려면 `for-pc/install-certificate.bat`을 접속할 PC에서 한 번 실행한다. 이 인증서는 이 주소에만 쓸 수 있다.

설치가 중간에 멈추면 `report/2-install.txt`의 끝부분에 무엇이 켜지지 않았는지 적힌다. 고친 뒤 `2-install.sh`를 다시 실행하면 끝나지 않은 설치는 `unfinished` 폴더로 옮기고 처음부터 만든다. 설치가 끝난 뒤에는 `unfinished`를 지워도 된다.

공유 폴더의 위치가 `볼륨 1`이 아니면 `/volume1`의 숫자를 바꾼다.

테스트하는 동안 **원본은 PC의 ERP**다. NAS에 적은 내용은 PC로 돌아오지 않는다.

## 실제로 옮기기

테스트에서 확인할 것: 직원 수와 최근 문서, 첨부파일 열기, PDF 받기, 인쇄, `backups`에 새 백업이 생기는지, 복구 한 번.

1. PC에서 ERP 쓰기를 멈추고 `DM_ERP_nas_package.bat`을 다시 실행한다.
2. NAS에 공유 폴더 `dm-erp`를 새로 만들고 위와 같이 설치한다. `dm-erp-test`가 켜져 있으면 먼저 `stop.sh`로 끈다(같은 포트를 쓴다).
3. 그날부터 NAS에서만 쓴다. PC의 데이터와 `backups` 폴더는 한 달 이상 지우지 않는다.

## 되돌리기

| 상황 | 방법 |
| --- | --- |
| 설치가 실패했거나 마음에 들지 않음 | PC에서 `DM_ERP_start`를 켜서 그대로 쓴다. 설치는 PC의 데이터를 바꾸지 않는다 |
| NAS의 ERP만 끄기 | `bash /volume1/dm-erp-test/stop.sh` |
| 며칠 전으로 되돌리기 | `bash /volume1/dm-erp-test/restore.sh 2027-01-05-023000` (이름은 `backups`에 있는 폴더). 지금 데이터를 먼저 백업하고, 되돌린 뒤 백업과 같은지 비교한다 |
| NAS에서 PC로 돌아가기 | NAS의 최신 백업 폴더를 PC의 `backups`에 복사하고 `npm run restore -- backups/폴더이름 --overwrite`. PC의 지금 데이터는 지워지므로 먼저 백업한다 |
| NAS 고장 | 새 NAS에 설치하면서 최신 백업 폴더를 `transfer`에 넣는다 |

## 업데이트

GitHub에서 병합 → PC에서 `DM_ERP_update` → `DM_ERP_nas_package` → `app` 폴더와 `.sh` 파일을 덮어써서 복사 → `2-install.sh` 실행. 백업을 먼저 하고, 백업에 실패하면 업데이트하지 않는다. `transfer`에 넣은 백업은 이미 데이터가 있으면 쓰지 않는다.

## 지켜야 할 것

- 공유기 포트포워딩, DSM의 외부 액세스(라우터 구성)에 3443을 **추가하지 않는다**. 집이나 휴대폰에서 쓰려면 VPN을 따로 준비한다.
- 자동 백업은 같은 NAS 안에 있다. `Hyper Backup`으로 `dm-erp` 폴더의 `backups`와 `config`를 외장 디스크나 다른 곳에 한 벌 더 둔다. `db` 폴더는 켜져 있는 동안 그대로 복사하면 쓸 수 없는 파일이 될 수 있다.
- `config`, `backups`, `transfer`에는 회사 정보와 열쇠가 들어 있다. 다른 사람에게 권한을 주지 않는다.
- 직원 계정은 ERP의 `설정 → 사용자·권한`에서 초대하고 임시 비밀번호를 만들어 준다.
