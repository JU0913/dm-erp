// 새 버전 받기. DM_ERP_update.bat을 더블클릭하면 실행된다.
// 새 버전 확인 → ERP 끄기 안내 → 백업 → 새 코드 받기 → 설치 → ERP 켜기. 중간에 실패하면 멈추고, 그때까지의 데이터는 그대로다.
import { execSync, spawnSync } from 'node:child_process';
import { createInterface } from 'node:readline/promises';

const run = (command) => execSync(command, { stdio: 'inherit' });
const read = (command) => execSync(command, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const succeeds = (command) => { try { read(command); return true; } catch { return false; } };
const step = (text) => console.log(`\n■ ${text}`);
const isRunning = () => fetch('http://localhost:3000/login').then((r) => r.ok, () => false);

async function main() {
  step('새 버전이 있는지 확인합니다');
  if (!succeeds('git fetch origin main')) throw new Error('GitHub에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 실행하세요.');
  if (read('git branch --show-current') !== 'main') {
    if (!succeeds('git checkout main')) throw new Error('main으로 바꾸지 못했습니다. 이 화면을 캡처해 보내 주세요.');
  }
  // npm install이 이 PC에 맞게 고쳐 둔 파일은 되돌려도 된다. 그 밖에 고친 파일이 있으면 건드리지 않고 멈춘다.
  if (read('git status --porcelain --untracked-files=no -- package-lock.json')) read('git checkout -- package-lock.json');
  const changed = read('git status --porcelain --untracked-files=no');
  if (changed) throw new Error(`이 PC에서 고친 파일이 있어 멈췄습니다. 이 화면을 캡처해 보내 주세요.\n${changed}`);
  if (read('git rev-list --count HEAD..origin/main') === '0') {
    console.log('이미 최신 버전입니다. GitHub에서 병합(Merge)을 눌렀는지 확인하세요.');
    return;
  }
  console.log(read('git log --merges --format="- %b" HEAD..origin/main') || '새 버전이 있습니다.');

  if (await isRunning()) {
    const ask = createInterface({ input: process.stdin, output: process.stdout });
    while (await isRunning()) await ask.question('\nERP가 켜져 있습니다. ERP가 실행 중인 다른 검은 창을 X로 닫은 뒤, 이 창에서 Enter를 누르세요. ');
    ask.close();
  }

  if (!succeeds('docker info')) throw new Error('Docker Desktop이 꺼져 있습니다. Docker Desktop을 켜고 Engine running이 나온 뒤 다시 실행하세요.');
  step('데이터를 백업합니다');
  run('npx supabase start');
  run('npm run -s backup');

  step('새 버전을 받습니다');
  run('git merge --ff-only origin/main');
  run('npm install --no-audit --no-fund');

  step('업데이트가 끝났습니다. ERP를 켭니다');
  // 새로 받은 시작 프로그램으로 켠다. 이 창이 새 ERP 창이 된다.
  process.title = 'DM ERP';
  process.exitCode = spawnSync(process.execPath, ['scripts/start.mjs'], { stdio: 'inherit' }).status ?? 1;
}

try {
  await main();
} catch (error) {
  console.error(`\n[멈춤] ${error.message}\n지금까지의 데이터는 그대로입니다.`);
  process.exitCode = 1;
}
