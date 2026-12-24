# 설치·백업·복구 스크립트가 함께 쓰는 부분. 이 폴더(공유 폴더 dm-erp…) 밖은 읽기만 한다.
set -u
export PATH="/usr/local/bin:/usr/local/sbin:/usr/bin:/usr/sbin:/bin:/sbin:$PATH"
export LC_ALL=C
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd -P)"
SHARE="$(basename "$DIR")"
PROJECT="$(printf '%s' "$SHARE" | tr -cd 'a-z0-9_-')"
ENV_FILE="$DIR/config/erp.env"
REPORT="$DIR/report"

say() { printf '%s\n' "$*"; }
step() { printf '\n■ %s\n' "$*"; }
stop() { printf '\n[멈춤] %s\n' "$*"; exit 1; }

# 회사의 다른 폴더에서 잘못 실행하면 아무것도 하지 않고 멈춘다.
guard() {
  [ "$(id -u)" = 0 ] || stop "작업 스케줄러에서 사용자를 root로 골라 다시 실행하세요."
  case "$DIR" in
    /volume[0-9]*/dm-erp|/volume[0-9]*/dm-erp-*) ;;
    *) stop "이 프로그램은 이름이 dm-erp 또는 dm-erp-test인 공유 폴더에서만 실행됩니다. 지금 위치: $DIR" ;;
  esac
  [ "$(printf '%s' "$DIR" | tr -cd '/' | wc -c)" = 2 ] || stop "공유 폴더 바로 아래에 두어야 합니다. 지금 위치: $DIR"
}

docker_ready() {
  command -v docker >/dev/null || stop "Docker를 찾지 못했습니다. 패키지 센터에서 Docker가 실행 중인지 확인하세요."
  docker info >/dev/null 2>&1 || stop "Docker가 꺼져 있습니다. 패키지 센터에서 Docker를 실행하세요."
  command -v docker-compose >/dev/null || stop "docker-compose를 찾지 못했습니다."
}

# 화면에 나오는 내용을 report 폴더에도 남긴다. 두 번 겹쳐 실행되면 뒤의 것을 멈춘다.
begin() {
  mkdir -p "$REPORT"
  exec > >(tee "$REPORT/$1.txt") 2>&1
  trap 'sleep 1' EXIT
  say "$(TZ=Asia/Seoul date '+%Y-%m-%d %H:%M') $SHARE"
  exec 9>"$REPORT/.lock"
  flock -n 9 || stop "다른 작업이 아직 끝나지 않았습니다. 잠시 뒤에 다시 실행하세요."
}

setting() { [ -f "$2" ] && sed -n "s/^$1=//p" "$2" | tr -d '\r' | tail -1; }

compose() {
  local files=(-f "$DIR/app/docker-compose.yml")
  [ -f "$DIR/config/compat" ] && files+=(-f "$DIR/app/docker-compose.compat-$(cat "$DIR/config/compat").yml")
  docker-compose --env-file "$ENV_FILE" -p "$PROJECT" "${files[@]}" "$@" </dev/null 9>&-
}
tool() { compose run --rm -T jobs node /tools/tools.mjs "$@"; }

# 문제가 생겼을 때 무엇이 켜지지 않았는지 보내 줄 수 있게 상태와 기록을 적고 멈춘다. 비밀번호는 가린다.
fail() {
  local name id
  for name in db auth rest storage web app; do
    id="$(compose ps -q "$name" 2>/dev/null)"
    [ -n "$id" ] || { say "-- $name: 없음"; continue; }
    say "-- $name: $(docker inspect --format '{{.State.Status}}, 다시 켜진 횟수 {{.RestartCount}}' "$id")"
    docker logs --tail 12 "$id" 2>&1 | cut -c1-300 | sed -E 's#(postgres(ql)?://[^:]+:)[^@]+@#\1***@#g'
  done
  stop "$*"
}

# 이름과 분: 컨테이너가 정상(healthy)이 될 때까지 기다린다.
healthy() {
  local id state i
  for i in $(seq 1 $(($2 * 12))); do
    id="$(compose ps -q "$1" 2>/dev/null)"
    state="$([ -n "$id" ] && docker inspect --format '{{.State.Health.Status}}' "$id" 2>/dev/null)"
    [ "$state" = healthy ] && return 0
    sleep 5
  done
  return 1
}
