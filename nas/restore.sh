#!/bin/bash
# 백업으로 되돌린다: bash restore.sh 2027-01-05-023000
# 지금 데이터를 먼저 백업하고, 되돌린 뒤에 백업과 똑같은지 비교한다.
. "$(dirname "${BASH_SOURCE[0]}")/app/lib.sh"
guard
begin restore
docker_ready
name="${1:-}"
[ -f "$DIR/config/ready" ] || stop "아직 설치되지 않았습니다."
if ! printf '%s' "$name" | grep -qE '^[0-9]{4}-[0-9]{2}-[0-9]{2}-[0-9]{6}$' || [ ! -f "$DIR/backups/$name/data.json" ]; then
  say "되돌릴 수 있는 백업:"; for d in "$DIR"/backups/*/data.json; do [ -f "$d" ] && say "  $(basename "$(dirname "$d")")"; done
  stop "명령 끝에 위의 이름 하나를 적어 다시 실행하세요. 예: bash $DIR/restore.sh 2027-01-05-023000"
fi
step "지금 데이터를 먼저 백업합니다"
compose run --rm -T jobs node /tools/backup.mjs backup || stop "지금 데이터를 백업하지 못해 되돌리지 않았습니다."
step "$name 백업으로 되돌립니다"
compose stop app jobs
result=0
compose run --rm -T jobs node /tools/backup.mjs restore "backups/$name" --overwrite && tool verify "backups/$name" && tool passwords || result=1
compose up -d || stop "ERP를 다시 켜지 못했습니다."
[ "$result" = 0 ] || stop "되돌리는 중에 문제가 있었습니다. 바로 전에 만든 백업이 backups 폴더에 있습니다. 이 파일을 보내 주세요."
healthy app 10 || stop "ERP가 정상으로 켜지지 않았습니다."
say "되돌렸습니다."
