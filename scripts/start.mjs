// 이 PC에서 혼자 쓸 때의 시작 명령(npm run erp). DM_ERP_start.bat을 더블클릭해도 된다.
// Supabase 켜기 → 하루 한 번 백업 → DB 업데이트 → 앱 켜기. 다른 PC에서 접속할 수 없는지 확인하고, 열려 있으면 알려준다.
import { execFileSync, execSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const URL = 'http://localhost:3000';
const run = (command) => execSync(command, { stdio: 'inherit' });
const read = (command) => execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const succeeds = (command) => { try { read(command); return true; } catch { return false; } };
const step = (text) => console.log(`\n■ ${text}`);

const FIREWALL_CHECK = `
$rule = Get-NetFirewallRule -Name 'dm-erp-local-only' -ErrorAction SilentlyContinue
$off = Get-NetFirewallProfile | Where-Object { $_.Enabled -eq 'False' }
if ($rule -and $rule.Enabled -eq 'True' -and $rule.Action -eq 'Block' -and -not $off) { 'blocked' }`;

/** 다른 PC에서 접속할 수 없는지. 포트가 127.0.0.1에만 묶여 있거나, 윈도우 방화벽 규칙이 켜져 있어야 한다. */
function isPrivate() {
  // Docker Desktop은 포트를 모든 주소(0.0.0.0)에 여는 것이 기본값이다.
  if (!/(0\.0\.0\.0|\[::\]|:::)/.test(read('docker ps --filter "name=_dm-erp" --format "{{.Ports}}"'))) return true;
  if (process.platform !== 'win32') return false;
  try {
    return execFileSync('powershell', ['-NoProfile', '-Command', FIREWALL_CHECK], { encoding: 'utf8' }).includes('blocked');
  } catch {
    return false;
  }
}

function main() {
  if (!succeeds('docker info')) throw new Error('Docker Desktop이 꺼져 있습니다. Docker Desktop을 켜고 Engine running이 나온 뒤 다시 실행하세요.');
  if (!existsSync('.env.local')) throw new Error('.env.local 파일이 없습니다. README의 "실행"을 보고 만들어 주세요.');

  step('데이터베이스를 켭니다');
  run('npx supabase start');
  if (isPrivate()) console.log('\n이 PC에서만 열리는 것을 확인했습니다.');
  else console.warn('\n[주의] 같은 네트워크의 다른 PC에서 접속할 수 있습니다. DM_ERP_firewall.bat을 더블클릭해 막은 뒤, 이 창을 끄고 다시 켜 주세요.');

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
