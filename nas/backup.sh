#!/bin/bash
# 지금 바로 백업한다. 자동 백업은 이것과 별도로 매일 새벽에 한다.
. "$(dirname "${BASH_SOURCE[0]}")/app/lib.sh"
guard
begin backup
docker_ready
[ -f "$DIR/config/ready" ] || stop "아직 설치되지 않았습니다."
compose run --rm -T jobs node /tools/backup.mjs backup || stop "백업하지 못했습니다."
say "backups 폴더에 저장했습니다."
