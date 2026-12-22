// 이 PC에서 혼자 쓸 때의 시작 명령(npm run erp). DM_ERP_start.bat을 더블클릭해도 된다.
// Supabase 켜기 → 하루 한 번 백업 → DB 업데이트 → 앱 켜기. 다른 PC에서 접속할 수 없는지 확인하고, 열려 있으면 알려준다.
import { execFileSync, execSync, spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';

const URL = 'http://localhost:3000';
const run = (command) => execSync(command, { stdio: 'inherit' });
const read = (command) => execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
const succeeds = (command) => { try { read(command); return true; } catch { return false; } };
const step = (text) => console.log(`\n■ ${text}`);

const RULE = { id: 'dm-erp-local-only', name: 'DM ERP - block other PCs' }; // scripts/firewall.ps1과 같아야 한다.

// Get-NetFirewallRule은 PC에 따라 관리자만 읽을 수 있어, 규칙이 저장된 레지스트리를 먼저 읽고 안 되면 netsh를 쓴다.
const FIREWALL_CHECK = `
if (Get-NetFirewallProfile | Where-Object { $_.Enabled -eq 'False' }) { 'firewall-off'; exit }
$rules = Get-ItemProperty 'HKLM:\\SYSTEM\\CurrentControlSet\\Services\\SharedAccess\\Parameters\\FirewallPolicy\\FirewallRules' -ErrorAction SilentlyContinue
if ($rules) {
  $rule = $rules.'${RULE.id}'
  if ($rule -like '*|Action=Block|*' -and $rule -like '*|Active=TRUE|*' -and $rule -like '*|Dir=In|*') { 'blocked' } else { 'missing' }
  exit
}
netsh advfirewall firewall show rule name='${RULE.name}' | Out-Null
if ($LASTEXITCODE -eq 0) { 'blocked' } else { 'missing' }`;

/** 다른 PC의 접속이 막혀 있는지. 막혀 있으면 undefined, 아니면 안내 문구. */
function exposure() {
  // Docker Desktop은 포트를 모든 주소(0.0.0.0)에 여는 것이 기본값이라 윈도우 방화벽 규칙으로 막는다.
  if (!/(0\.0\.0\.0|\[::\]|:::)/.test(read('docker ps --filter "name=_dm-erp" --format "{{.Ports}}"'))) return undefined;
  if (process.platform !== 'win32') return '데이터베이스 포트가 네트워크에 열려 있습니다.';
  let state = '';
  try {
    state = execFileSync('powershell', ['-NoProfile', '-Command', FIREWALL_CHECK], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    // 아래의 '확인하지 못했습니다'로 안내한다.
  }
  if (state === 'blocked') return undefined;
  if (state === 'missing') return '다른 PC의 접속을 막는 방화벽 규칙이 없습니다. DM_ERP_firewall.bat을 더블클릭하고 "예"를 누른 뒤 다시 켜 주세요.';
  if (state === 'firewall-off') return '윈도우 방화벽이 꺼져 있어 다른 PC에서 접속할 수 있습니다. 이 화면을 캡처해 알려 주세요.';
  return '방화벽 상태를 확인하지 못했습니다. 이 화면을 캡처해 알려 주세요.';
}

const openBrowser = () => { if (process.platform === 'win32') execSync(`start "" "${URL}"`, { shell: 'cmd.exe' }); };
const isRunning = () => fetch(`${URL}/login`).then((r) => r.ok, () => false);

async function main() {
  if (await isRunning()) {
    console.log(`ERP가 이미 켜져 있습니다. 브라우저에서 ${URL} 을 여세요.`);
    openBrowser();
    return;
  }
  if (!succeeds('docker info')) throw new Error('Docker Desktop이 꺼져 있습니다. Docker Desktop을 켜고 Engine running이 나온 뒤 다시 실행하세요.');
  if (!existsSync('.env.local')) throw new Error('.env.local 파일이 없습니다. README의 "실행"을 보고 만들어 주세요.');

  step('데이터베이스를 켭니다');
  run('npx supabase start');
  const warning = exposure();
  console.log(warning ? `\n[주의] ${warning}\n그때까지 실제 직원 정보는 넣지 마세요.` : '\n이 PC에서만 열리는 것을 확인했습니다.');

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
  // 첫 화면은 준비에 몇 초가 걸린다. 앞의 확인이 끝난 뒤에 다시 물어야 브라우저가 한 번만 열린다.
  while (!(await isRunning())) await new Promise((resolve) => setTimeout(resolve, 1000));
  openBrowser();
}

try {
  await main();
} catch (error) {
  console.error(`\n[멈춤] ${error.message}`);
  process.exitCode = 1;
}
