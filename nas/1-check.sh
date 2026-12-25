#!/bin/bash
# 설치할 수 있는지 살펴보기만 한다. report 폴더에 결과를 적는 것 말고는 아무것도 바꾸지 않는다.
. "$(dirname "${BASH_SOURCE[0]}")/app/lib.sh"
guard
begin 1-check
docker_ready
bad=0; warn=0
ok() { say "[좋음] $*"; }
note() { say "[주의] $*"; warn=$((warn + 1)); }
no() { say "[설치 불가] $*"; bad=$((bad + 1)); }

step "NAS"
say "모델 $(sed -n 's/^upnpmodelname="\(.*\)"/\1/p' /etc.defaults/synoinfo.conf 2>/dev/null), $(sed -n 's/^\(productversion\|buildnumber\|smallfixnumber\)="\(.*\)"/\2/p' /etc.defaults/VERSION 2>/dev/null | tr '\n' ' '), 커널 $(uname -r)"
[ "$(uname -m)" = x86_64 ] && ok "프로세서가 맞습니다." || no "이 프로그램은 인텔·AMD 64비트 NAS용입니다."
say "파일 시스템: $(df -T "$DIR" | awk 'NR==2{print $2}')"

step "Docker"
version="$(docker version --format '{{.Server.Version}}')"
case "$version" in 1.*|17.*|18.0[0-6].*) no "Docker $version 은 너무 오래되었습니다. 패키지 센터에서 업데이트하세요." ;; *) ok "Docker $version" ;; esac
composev="$(docker-compose version --short 2>/dev/null)"
case "$composev" in 1.2[89].*|2.*|v2.*|5.*|v5.*) ok "docker-compose $composev" ;; *) no "docker-compose $composev 은 1.28 이상이어야 합니다." ;; esac
running="$(docker ps --format '{{.Names}}' | grep -v "^${PROJECT}_" | tr '\n' ' ')"
say "이미 쓰고 있는 다른 컨테이너(건드리지 않습니다): ${running:-없음}"

step "메모리와 저장 공간"
total=$(awk '/^MemTotal/{print int($2/1024)}' /proc/meminfo); free=$(awk '/^MemAvailable/{print int($2/1024)}' /proc/meminfo)
if [ -n "$(docker ps -q --filter "name=^${PROJECT}_")" ]; then say "메모리 전체 ${total}MB, 남은 양 ${free}MB (이 ERP가 켜져 있는 상태)"
elif [ "$free" -lt 700 ]; then no "메모리가 부족합니다. 전체 ${total}MB, 남은 양 ${free}MB (700MB 이상 필요)"
elif [ "$free" -lt 1200 ]; then note "메모리가 빠듯합니다. 전체 ${total}MB, 남은 양 ${free}MB. 시험은 할 수 있지만 계속 쓰려면 메모리를 늘리는 것이 좋습니다."
else ok "메모리 전체 ${total}MB, 남은 양 ${free}MB"; fi
disk=$(df -Pk "$DIR" | awk 'NR==2{print int($4/1048576)}')
[ "$disk" -ge 15 ] && ok "저장 공간 ${disk}GB 남음" || no "저장 공간이 ${disk}GB 남았습니다(15GB 이상 필요)."

step "접속 주소"
host="$(setting ERP_HOST "$DIR/settings.env")"; port="$(setting ERP_PORT "$DIR/settings.env")"
ip -4 addr show | grep -q "inet ${host}/" && ok "이 NAS의 주소가 $host 입니다." || no "이 NAS의 주소가 $host 가 아닙니다. settings.env를 확인하세요."
if [ -z "$(docker ps -q --filter "name=^${PROJECT}_web")" ] && netstat -tln 2>/dev/null | grep -qE "[:.]${port}[[:space:]]"; then no "$port 번 포트를 다른 프로그램이 쓰고 있습니다. settings.env의 ERP_PORT를 바꾸세요."; else ok "$port 번 포트를 쓸 수 있습니다."; fi

step "설치할 파일"
. "$DIR/app/images/list.env" 2>/dev/null
missing=0; for f in ${IMAGE_FILES:-none}; do [ -f "$DIR/app/images/$f" ] || missing=1; done
[ "$missing" = 0 ] && ok "프로그램 파일이 모두 있습니다." || no "app/images 폴더에 빠진 파일이 있습니다. PC에서 폴더째 다시 복사하세요."
if [ -f "$ENV_FILE" ]; then ok "이미 설치되어 있어 데이터는 그대로 두고 업데이트합니다."
elif ls "$DIR"/transfer/*/data.json >/dev/null 2>&1; then ok "옮길 데이터가 있습니다."
else no "transfer 폴더에 옮길 데이터가 없습니다."; fi

step "결과"
[ "$bad" = 0 ] && say "설치할 수 있습니다. (주의 $warn개)" || say "설치하지 마세요. '설치 불가' $bad개를 먼저 해결해야 합니다."
[ "$bad" = 0 ]
