#!/bin/bash
# 설치와 업데이트. 이 폴더 안에만 저장하고, 이름이 "공유폴더이름_"으로 시작하는 컨테이너만 만든다.
. "$(dirname "${BASH_SOURCE[0]}")/app/lib.sh"
guard
begin 2-install
. "$DIR/app/images/list.env" || stop "app/images/list.env가 없습니다. PC에서 폴더째 다시 복사하세요."
host="$(setting ERP_HOST "$DIR/settings.env")"; port="$(setting ERP_PORT "$DIR/settings.env")"
[ -n "$host" ] && [ -n "$port" ] || stop "settings.env에 NAS 주소와 포트가 없습니다."
ip -4 addr show | grep -q "inet ${host}/" || stop "이 NAS의 주소가 $host 가 아닙니다. 1-check.sh를 먼저 실행하세요."
APP="dm-erp:$ERP_VERSION"

step "프로그램을 불러옵니다 (몇 분 걸립니다)"
i=0
for f in $IMAGE_FILES; do
  i=$((i + 1)); name="$(printf '%s' "$IMAGE_NAMES" | cut -d' ' -f$i)"
  if docker image inspect "$name" >/dev/null 2>&1; then say "$name 있음"; continue; fi
  [ -f "$DIR/app/images/$f" ] || stop "$f 파일이 없습니다. PC에서 폴더째 다시 복사하세요."
  docker load -i "$DIR/app/images/$f" || stop "$f 를 불러오지 못했습니다. 복사가 덜 되었거나 저장 공간이 부족할 수 있습니다."
done

step "이 NAS의 Docker에서 정상 동작하는지 확인합니다"
# 예전 Docker는 새 이미지가 쓰는 기능(clone3)을 막는다. 실제로 켜 보고, 막히는 것만 그 제한을 푼다.
open="--security-opt seccomp=unconfined"
app_probe='const {Worker}=require("node:worker_threads");require("fs").accessSync("/app/server.js");new Worker("1",{eval:true}).on("exit",()=>require("child_process").execFileSync("/usr/local/bin/caddy",["version"]))'
app_runs() { docker run --rm --network none $1 --entrypoint node "$APP" -e "$app_probe"; }
db_runs() { docker run --rm --network none $1 --user postgres --entrypoint sh "${IMAGE_NAMES%% *}" -c 'initdb -D /tmp/probe >/dev/null 2>&1 || initdb -D /tmp/probe2'; }
mkdir -p "$DIR/config"; chmod 700 "$DIR/config"; compat=""
if ! app_runs "" >/dev/null 2>&1; then
  app_runs "$open" || stop "이 NAS에서는 프로그램이 실행되지 않습니다. 이 파일을 보내 주세요."
  compat=all
fi
if ! db_runs "" >/dev/null 2>&1; then
  db_runs "$open" || stop "이 NAS에서는 데이터베이스가 실행되지 않습니다. 이 파일을 보내 주세요."
  compat="${compat:-db}"
fi
if [ -n "$compat" ]; then echo "$compat" > "$DIR/config/compat"; say "오래된 Docker에 맞춘 방식으로 켭니다($compat)."; else rm -f "$DIR/config/compat"; say "정상입니다."; fi

installed=0; [ -f "$ENV_FILE" ] && [ -n "$(ls -A "$DIR/db" 2>/dev/null)" ] && installed=1
if [ "$installed" = 1 ]; then
  step "업데이트하기 전에 백업합니다"
  if [ -n "$(compose ps -q db)" ] && [ -f "$DIR/config/ready" ]; then
    compose up -d --no-recreate db auth rest storage web || stop "데이터베이스를 켜지 못했습니다."
    healthy db 5 && compose run --rm -T jobs node /tools/backup.mjs backup || stop "백업하지 못해 업데이트하지 않았습니다. 지금 ERP는 그대로입니다."
  else say "아직 설치가 끝나지 않은 상태라 건너뜁니다."; fi
fi

step "설정을 준비합니다"
net="$(setting ERP_NET "$ENV_FILE")"
if [ -z "$net" ]; then
  used="$(ip -4 route show; for n in $(docker network ls -q); do docker network inspect --format '{{range .IPAM.Config}}{{.Subnet}} {{end}}' "$n"; done)"
  for n in 10.213.77 10.213.78 10.214.77 10.214.78 192.168.213; do
    case "$used" in *"$n."*) ;; *) net=$n; break ;; esac
  done
  [ -n "$net" ] || stop "내부 통신에 쓸 주소를 찾지 못했습니다."
fi
docker run --rm --network none --user 0 $([ "$compat" = all ] && echo "$open") -v "$DIR:/erp" \
  -e ERP_DIR="$DIR" -e ERP_HOST="$host" -e ERP_PORT="$port" -e ERP_NET="$net" -e ERP_VERSION="$ERP_VERSION" \
  --entrypoint node "$APP" /tools/tools.mjs setup || stop "설정을 만들지 못했습니다."

step "데이터베이스를 켭니다 (처음에는 5분 넘게 걸릴 수 있습니다)"
# 컨테이너는 모두 새로 만든다. 데이터는 db·files 폴더에 있어 지워지지 않는다.
compose down --remove-orphans
compose up -d db || stop "데이터베이스를 켜지 못했습니다."
healthy db 15 || stop "데이터베이스가 정상으로 켜지지 않았습니다."
compose up -d auth rest storage web || stop "서버를 켜지 못했습니다."

step "데이터베이스 구조를 맞춥니다"
tool migrate || stop "데이터베이스 구조를 맞추지 못했습니다. PC의 ERP는 그대로이니 계속 PC에서 쓰세요."

if [ ! -f "$DIR/config/ready" ]; then
  step "PC에서 가져온 데이터를 넣고 비교합니다"
  tool import || stop "데이터를 옮기지 못했습니다. PC의 ERP는 그대로이니 계속 PC에서 쓰세요."
fi
tool passwords || stop "임시 비밀번호를 만들지 못했습니다."
touch "$DIR/config/ready"

step "ERP를 켭니다"
compose up -d --remove-orphans || stop "ERP를 켜지 못했습니다."
healthy app 10 || stop "ERP가 정상으로 켜지지 않았습니다."
code="$(curl -sk --noproxy '*' -o /dev/null -m 30 -w '%{http_code}' "https://$host:$port/login")"
[ "$code" = 200 ] || stop "접속 확인에 실패했습니다($code)."
cp "$DIR/app/images/list.env" "$DIR/config/installed.env"

step "끝났습니다"
say "회사 안의 PC에서 https://$host:$port 로 들어가세요."
[ -f "$REPORT/first-login.txt" ] && say "처음 로그인할 비밀번호는 report 폴더의 first-login.txt에 있습니다."
say "지금 쓰는 메모리:"; docker stats --no-stream --format '  {{.Name}} {{.MemUsage}}' $(compose ps -q)
awk '/^MemAvailable/{print "  NAS에 남은 메모리 " int($2/1024) "MB"}' /proc/meminfo
