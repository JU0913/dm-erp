// 이 PC에서 혼자 쓸 때의 시작 명령(npm run erp). DM_ERP_start.bat을 더블클릭해도 된다.
// Supabase 켜기 → 하루 한 번 백업 → DB 업데이트 → 앱 켜기. 모두 이 PC에서만 열리게 한다.
import { execSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const NETWORK = 'dm-erp-local';
const URL = 'http://localhost:3000';
const run = (command) => execSync(command, { stdio: 'inherit' });
const read = (command) => execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const succeeds = (command) => { try { read(command); return true; } catch { return false; } };
const step = (text) => console.log(`\n■ ${text}`);

/** 다른 PC에서 접속할 수 있게 열린 포트가 있는지. 127.0.0.1에만 묶여 있어야 한다. */
const isExposed = () => /(0\.0\.0\.0|\[::\]|:::)/.test(read('docker ps --filter "name=_dm-erp" --format "{{.Ports}}"'));

function main() {
  if (!succeeds('docker info')) throw new Error('Docker Desktop이 꺼져 있습니다. Docker Desktop을 켜고 Engine running이 나온 뒤 다시 실행하세요.');
  if (!existsSync('.env.local')) throw new Error('.env.local 파일이 없습니다. README의 "실행"을 보고 만들어 주세요.');

  step('데이터베이스를 켭니다');
  if (!succeeds(`docker network inspect ${NETWORK}`)) {
    run(`docker network create -o "com.docker.network.bridge.host_binding_ipv4=127.0.0.1" ${NETWORK}`);
  }
  if (isExposed()) {
    console.log('다른 PC에서도 접속할 수 있는 상태로 켜져 있어, 껐다가 이 PC 전용으로 다시 켭니다. 데이터는 그대로입니다.');
    run('npx supabase stop');
  }
  run(`npx supabase start --network-id ${NETWORK}`);
  if (isExposed()) {
    console.warn('\n[주의] 데이터베이스가 아직 같은 네트워크의 다른 PC에 열려 있습니다. 실제 직원 정보를 넣지 말고 이 화면을 캡처해 알려 주세요.');
  } else {
    console.log('이 PC에서만 열리는 것을 확인했습니다.');
  }

  // 업데이트하기 전에 백업한다. 백업에 실패하면 멈춘다.
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
  const done = existsSync('backups') && readdirSync('backups').some((name) => name.startsWith(today) && existsSync(`backups/${name}/data.json`));
  if (done) step('오늘 백업이 이미 있습니다');
  else { step('오늘 첫 실행이라 백업합니다'); run('npm run -s backup'); }

  step('데이터베이스를 최신으로 맞춥니다');
  run('npx supabase migration up');

  step(`앱을 켭니다. 끌 때는 이 창에서 Ctrl + C를 누르세요 (${URL})`);
  const app = spawn('npm run dev', { stdio: 'inherit', shell: true });
  app.on('exit', (code) => process.exit(code ?? 0));
  if (process.platform === 'win32') {
    const timer = setInterval(() => fetch(`${URL}/login`).then(() => { clearInterval(timer); execSync(`start "" "${URL}"`, { shell: 'cmd.exe' }); }).catch(() => {}), 1000);
  }
}

try {
  main();
} catch (error) {
  console.error(`\n[멈춤] ${error.message}`);
  process.exitCode = 1;
}
