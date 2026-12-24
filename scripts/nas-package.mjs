// NAS로 옮길 폴더(nas-package)를 만든다. DM_ERP_nas_package.bat을 더블클릭하면 실행된다.
// PC의 ERP와 데이터는 바꾸지 않는다. 데이터는 읽어서 백업한 것만 담는다.
import { execFileSync, execSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline/promises';
import path from 'node:path';

const OUT = 'nas-package';
// nas/docker-compose.yml과 같아야 한다. PC에서 쓰는 Supabase와 같은 버전이라 대부분 이미 받아져 있다.
const SERVICES = [...readFileSync('nas/docker-compose.yml', 'utf8').matchAll(/image: (public\.ecr\.aws\/\S+)/g)].map((m) => m[1]);

const run = (file, ...args) => execFileSync(file, args, { stdio: 'inherit' });
const npm = (command) => execSync(command, { stdio: 'inherit' });
const read = (file, ...args) => execFileSync(file, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
const succeeds = (...args) => { try { read(...args); return true; } catch { return false; } };
const step = (text) => console.log(`\n■ ${text}`);
const isRunning = () => fetch('http://localhost:3000/login').then((r) => r.ok, () => false);
const size = (dir) => readdirSync(dir, { recursive: true }).reduce((sum, f) => { const s = statSync(path.join(dir, f)); return sum + (s.isFile() ? s.size : 0); }, 0);

async function main() {
  const ask = createInterface({ input: process.stdin, output: process.stdout });
  const saved = existsSync(`${OUT}/settings.env`) ? readFileSync(`${OUT}/settings.env`, 'utf8') : '';
  const before = saved.match(/^ERP_HOST=(\S+)/m)?.[1];
  console.log('이 PC의 ERP를 NAS에서 쓸 수 있는 폴더로 만듭니다. 10~30분쯤 걸리고, 그동안 ERP를 쓸 수 없습니다.\nPC의 데이터는 그대로 남습니다.');
  let host = '';
  while (!/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)\d+\.\d+(\.\d+)?$/.test(host) || host.split('.').length !== 4) {
    host = (await ask.question(`\nNAS의 내부망 주소를 적고 Enter를 누르세요${before ? ` (그냥 Enter를 누르면 ${before})` : ' (예: 192.168.0.10)'}: `)).trim() || before || '';
  }
  while (await isRunning()) await ask.question('\nERP가 켜져 있습니다. ERP가 실행 중인 다른 검은 창을 X로 닫은 뒤, 이 창에서 Enter를 누르세요. ');
  ask.close();
  if (!succeeds('docker', 'info')) throw new Error('Docker Desktop이 꺼져 있습니다. Docker Desktop을 켜고 Engine running이 나온 뒤 다시 실행하세요.');
  const changed = read('git', 'status', '--porcelain', '--untracked-files=no', '--', '.', ':!package-lock.json');
  if (changed) throw new Error(`이 PC에서 고친 파일이 있어 멈췄습니다. 이 화면을 캡처해 보내 주세요.\n${changed}`);
  const version = read('git', 'rev-parse', '--short=10', 'HEAD');

  step('데이터를 백업합니다');
  npm('npx supabase start');
  npm('npx supabase migration up');
  npm('npm run -s backup');
  const backup = readdirSync('backups').filter((n) => existsSync(`backups/${n}/data.json`)).sort().at(-1);

  step('메모리를 비우려고 데이터베이스를 잠시 끕니다 (데이터는 그대로입니다)');
  npm('npx supabase stop');

  const fresh = `${OUT}.new`;
  rmSync(fresh, { recursive: true, force: true });
  mkdirSync(`${fresh}/app/images`, { recursive: true });

  step('NAS용 프로그램을 만듭니다 (가장 오래 걸립니다)');
  // 커밋된 소스만 쓴다. 이 PC의 키(.env.local)나 백업이 프로그램에 섞이지 않는다.
  const source = `${fresh}/app/source.tar`;
  run('git', '-c', 'core.autocrlf=false', 'archive', '--format=tar', '-o', source, 'HEAD');
  const context = `${fresh}/context`;
  mkdirSync(context);
  run('tar', '-xf', source, '-C', context);
  run('docker', 'build', '--platform', 'linux/amd64', '--provenance=false', '-t', `dm-erp:${version}`, context);

  step('NAS로 옮길 파일을 모읍니다');
  const names = [...SERVICES, `dm-erp:${version}`];
  const files = names.map((n) => `${n.split('/').at(-1).replace(':', '-')}.tar`);
  for (const [i, name] of names.entries()) {
    console.log(`  ${files[i]}`);
    if (!succeeds('docker', 'image', 'inspect', name)) run('docker', 'pull', '--platform', 'linux/amd64', name);
    run('docker', 'save', '-o', `${fresh}/app/images/${files[i]}`, name);
  }
  writeFileSync(`${fresh}/app/images/list.env`, `ERP_VERSION="${version}"\nIMAGE_FILES="${files.join(' ')}"\nIMAGE_NAMES="${names.join(' ')}"\n`);
  for (const f of ['docker-compose.yml', 'docker-compose.compat-db.yml', 'docker-compose.compat-all.yml', 'lib.sh', 'db']) cpSync(`${context}/nas/${f}`, `${fresh}/app/${f}`, { recursive: true });
  for (const f of ['1-check.sh', '2-install.sh', 'backup.sh', 'restore.sh', 'stop.sh']) copyFileSync(`${context}/nas/${f}`, `${fresh}/${f}`);
  writeFileSync(`${fresh}/settings.env`, `ERP_HOST=${host}\nERP_PORT=${saved.match(/^ERP_PORT=(\d+)/m)?.[1] ?? '3443'}\n`);
  cpSync(`backups/${backup}`, `${fresh}/transfer/${backup}`, { recursive: true });
  const aiKey = existsSync('.env.local') && readFileSync('.env.local', 'utf8').match(/^ERP_AI_KEY=\S+/m)?.[0];
  if (aiKey) writeFileSync(`${fresh}/transfer/ai-key.env`, `${aiKey}\n`);
  rmSync(context, { recursive: true });
  rmSync(OUT, { recursive: true, force: true });
  renameSync(fresh, OUT);

  step('다 만들었습니다');
  console.log(`폴더: ${path.resolve(OUT)} (${(size(OUT) / 1024 ** 3).toFixed(1)}GB)\n이 폴더 안의 것을 모두 NAS의 새 공유 폴더로 복사하세요. 회사 정보가 들어 있으니 다른 곳에는 올리지 마세요.\nPC의 ERP를 계속 쓰려면 DM_ERP_start를 두 번 클릭하세요.`);
  if (process.platform === 'win32') try { execFileSync('explorer', [path.resolve(OUT)]); } catch { /* 탐색기는 정상일 때도 1을 돌려준다. */ }
}

try {
  await main();
} catch (error) {
  console.error(`\n[멈춤] ${error.message}\nPC의 데이터는 그대로입니다. DM_ERP_start로 다시 켤 수 있습니다.`);
  process.exitCode = 1;
}
