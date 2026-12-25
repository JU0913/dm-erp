#!/bin/bash
# ERP만 끈다. 데이터는 지우지 않는다. 다시 켤 때는 2-install.sh를 실행한다.
. "$(dirname "${BASH_SOURCE[0]}")/app/lib.sh"
guard
begin stop
docker_ready
[ -f "$ENV_FILE" ] || stop "아직 설치되지 않았습니다."
compose stop && say "ERP를 껐습니다. 데이터는 그대로 있습니다."
