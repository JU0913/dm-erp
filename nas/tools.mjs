// NAS 안에서만 쓰는 도구. 설치 스크립트와 jobs 컨테이너가 부른다.
//   setup      비밀번호·키·인증서를 처음 한 번 만들고 폴더를 준비한다
//   migrate    데이터베이스를 최신 구조로 맞춘다
//   import     비어 있는 데이터베이스에 PC에서 가져온 백업을 넣고, 한 줄씩 비교한다
//   passwords  비밀번호가 없는 관리자에게 임시 비밀번호를 만든다
//   jobs       하루 한 번 자동 백업하고 오래된 백업을 정리한다
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash, createHmac, generateKeyPairSync, randomBytes, randomInt, randomUUID } from 'node:crypto';
import { chmodSync, chownSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const NODE = 1000; // 이미지 안의 node 사용자
const TOOLS = import.meta.dirname;
const say = (text) => console.log(text);
const readEnv = (file) => (existsSync(file) ? Object.fromEntries(readFileSync(file, 'utf8').split(/\r?\n/).filter((l) => /^[A-Z_]+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : {});

/** 서버끼리 쓰는 열쇠. 역할과 만료일을 JWT_SECRET으로 서명한다. */
export function signKey(role, secret, now = Math.floor(Date.now() / 1000)) {
  const part = (v) => Buffer.from(JSON.stringify(v)).toString('base64url');
  const body = `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ role, iss: 'supabase', iat: now, exp: now + 10 * 365 * 86400 })}`;
  return `${body}.${createHmac('sha256', secret).update(body).digest('base64url')}`;
}

/** 로그인 표를 서명하는 열쇠. 공개 열쇠로 앱이 스스로 확인하므로 화면을 열 때마다 로그인 서버에 묻지 않는다(PC와 같은 방식). */
export function signingKeys(secret) {
  const { d, x, y } = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ format: 'jwk' });
  const shared = { kty: 'oct', k: Buffer.from(secret).toString('base64url'), alg: 'HS256' };
  const open = { kty: 'EC', kid: randomUUID(), use: 'sig', alg: 'ES256', ext: true, crv: 'P-256', x, y };
  return { JWT_KEYS: JSON.stringify([{ ...open, key_ops: ['sign', 'verify'], d }, shared]), JWT_JWKS: JSON.stringify({ keys: [{ ...open, key_ops: ['verify'] }, shared] }) };
}

function setup() {
  const root = '/erp';
  const { ERP_DIR, ERP_HOST, ERP_PORT, ERP_NET, ERP_VERSION } = process.env;
  for (const [dir, mode, owner] of [['config', 0o700, 0], ['config/certs', 0o700, NODE], ['db', 0o700, null], ['files', 0o700, null], ['backups', 0o755, NODE], ['transfer', 0o755, NODE], ['report', 0o755, NODE], ['for-pc', 0o755, 0]]) {
    const target = path.join(root, dir);
    if (!existsSync(target)) { mkdirSync(target, { recursive: true }); chmodSync(target, mode); }
    if (owner !== null) chownSync(target, owner, owner);
  }
  const file = path.join(root, 'config/erp.env');
  const old = readEnv(file);
  // 데이터가 있는데 비밀번호 파일만 없으면 새로 만들지 않는다. 새 비밀번호로는 예전 데이터를 열 수 없다.
  if (!old.POSTGRES_PASSWORD && readdirSync(path.join(root, 'db')).length) throw new Error('데이터는 있는데 config/erp.env가 없습니다. 백업해 둔 config 폴더를 되돌린 뒤 다시 실행하세요.');
  const JWT_SECRET = old.JWT_SECRET || randomBytes(32).toString('hex');
  const handed = path.join(root, 'transfer/ai-key.env'); // PC에서 쓰던 AI 키. 옮긴 뒤 지운다.
  const env = {
    ERP_DIR, ERP_HOST, ERP_PORT, ERP_NET: old.ERP_NET || ERP_NET, ERP_VERSION, ERP_URL: `https://${ERP_HOST}:${ERP_PORT}`,
    POSTGRES_PASSWORD: old.POSTGRES_PASSWORD || randomBytes(24).toString('hex'), JWT_SECRET,
    ANON_KEY: old.ANON_KEY || signKey('anon', JWT_SECRET), SERVICE_KEY: old.SERVICE_KEY || signKey('service_role', JWT_SECRET),
    ...(old.JWT_KEYS ? { JWT_KEYS: old.JWT_KEYS, JWT_JWKS: old.JWT_JWKS } : signingKeys(JWT_SECRET)),
    ERP_AI_KEY: readEnv(handed).ERP_AI_KEY || old.ERP_AI_KEY || '',
  };
  writeFileSync(`${file}.new`, `# 설치 프로그램이 만든 비밀번호와 키. 다른 사람에게 보내지 마세요.\n${Object.entries(env).map(([k, v]) => `${k}=${v}`).join('\n')}\n`, { mode: 0o600 });
  renameSync(`${file}.new`, file);
  rmSync(handed, { force: true });

  const key = path.join(root, 'config/pgsodium_root.key');
  if (!existsSync(key)) writeFileSync(key, randomBytes(32).toString('hex'), { mode: 0o644 });

  const crt = path.join(root, 'config/certs/erp.crt');
  const subject = existsSync(crt) ? execFileSync('openssl', ['x509', '-in', crt, '-noout', '-ext', 'subjectAltName'], { encoding: 'utf8' }) : '';
  const fresh = subject.includes(`IP Address:${ERP_HOST}\n`) && spawnSync('openssl', ['x509', '-in', crt, '-noout', '-checkend', String(60 * 86400)]).status === 0;
  if (!fresh) {
    // 이 주소 하나에만 쓰는 인증서다. CA가 아니라서 새어 나가도 다른 사이트를 흉내 낼 수 없다.
    execFileSync('openssl', ['req', '-x509', '-newkey', 'ec', '-pkeyopt', 'ec_paramgen_curve:prime256v1', '-nodes', '-days', '1095', '-subj', '/CN=DM ERP NAS',
      '-addext', `subjectAltName=IP:${ERP_HOST}`, '-addext', 'basicConstraints=critical,CA:FALSE', '-addext', 'keyUsage=critical,digitalSignature', '-addext', 'extendedKeyUsage=serverAuth',
      '-keyout', path.join(root, 'config/certs/erp.key'), '-out', crt], { stdio: ['ignore', 'ignore', 'pipe'] });
    say('접속 인증서를 만들었습니다.');
  }
  for (const name of ['erp.crt', 'erp.key']) { const f = path.join(root, 'config/certs', name); chownSync(f, NODE, NODE); chmodSync(f, 0o600); }
  writeFileSync(path.join(root, 'for-pc/dm-erp.crt'), readFileSync(crt), { mode: 0o644 });
  writeFileSync(path.join(root, 'for-pc/install-certificate.bat'), ['@echo off', 'chcp 65001 >nul', 'title DM ERP', 'echo 이 PC가 ERP 접속 인증서를 믿도록 등록합니다. 확인 창이 나오면 "예"를 누르세요.', 'copy /y "%~dp0dm-erp.crt" "%TEMP%\\dm-erp.crt" >nul', 'certutil -user -addstore Root "%TEMP%\\dm-erp.crt"', 'del "%TEMP%\\dm-erp.crt"', `echo 끝났습니다. 브라우저를 모두 닫았다가 다시 열고 https://${ERP_HOST}:${ERP_PORT} 으로 들어가세요.`, 'pause', ''].join('\r\n'), { mode: 0o644 });
  say('설정을 준비했습니다.');
}

async function database() {
  const { default: pg } = await import('pg');
  const db = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
  await db.connect();
  return db;
}
const API = process.env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = process.env.SUPABASE_SECRET_KEY;

/** 로그인·파일 서버가 자기 표를 다 만든 뒤에 ERP의 표를 만들어야 한다. */
async function waitForServices() {
  const until = Date.now() + 10 * 60_000;
  for (const url of ['/auth/v1/health', '/storage/v1/status', '/rest/v1/']) {
    for (;;) {
      const ok = await fetch(API + url, { headers: { apikey: KEY, authorization: `Bearer ${KEY}` }, signal: AbortSignal.timeout(10_000) }).then((r) => r.ok, () => false);
      if (ok) break;
      if (Date.now() > until) throw new Error(`서버가 켜지지 않았습니다(${url}).`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

async function migrate() {
  await waitForServices();
  const db = await database();
  try {
    await db.query('create schema if not exists supabase_migrations; create table if not exists supabase_migrations.schema_migrations (version text not null primary key, statements text[], name text)');
    const done = new Set((await db.query('select version from supabase_migrations.schema_migrations')).rows.map((r) => r.version));
    const files = readdirSync(path.join(TOOLS, 'migrations')).filter((f) => /^\d+_.+\.sql$/.test(f)).sort();
    const newer = [...done].filter((v) => !files.some((f) => f.startsWith(`${v}_`)));
    if (newer.length) throw new Error(`데이터베이스가 이 프로그램보다 새 버전입니다(${newer.join(', ')}). 최신 프로그램으로 설치하세요.`);
    let count = 0;
    for (const file of files) {
      const [, version, name] = file.match(/^(\d+)_(.+)\.sql$/);
      if (done.has(version)) continue;
      await db.query('begin');
      try {
        await db.query(readFileSync(path.join(TOOLS, 'migrations', file), 'utf8'));
        await db.query('insert into supabase_migrations.schema_migrations (version, name) values ($1, $2)', [version, name]);
        await db.query('commit');
      } catch (error) {
        await db.query('rollback');
        throw new Error(`${file}: ${error.message}`);
      }
      count += 1;
    }
    await db.query(`notify pgrst, 'reload schema'`);
    say(count ? `데이터베이스 구조 ${count}개를 적용했습니다.` : '데이터베이스가 이미 최신입니다.');
  } finally { await db.end(); }
}

const run = (...args) => spawnSync(process.execPath, [path.join(TOOLS, 'backup.mjs'), ...args], { stdio: 'inherit' }).status === 0;
const isBackup = (name) => /^\d{4}-\d{2}-\d{2}-\d{6}$/.test(name);
const complete = (dir) => existsSync(path.join(dir, 'data.json'));

/** 백업에 있던 값과 지금 값을 모든 표에서 한 줄씩, 파일은 내용까지 비교한다. */
async function verify(dir) {
  const db = await database();
  const canon = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canon(v[k])])) : Array.isArray(v) ? v.map(canon) : v);
  const data = JSON.parse(readFileSync(path.join(dir, 'data.json'), 'utf8'));
  const wrong = [];
  let rows = 0;
  try {
    for (const [table, before] of Object.entries(data.tables)) {
      const name = table.split('.').map((n) => `"${n}"`).join('.');
      const { rows: now } = await db.query(`select to_jsonb(t) as row from ${name} t`);
      const keys = before.length ? Object.keys(before[0]) : [];
      const line = (row) => JSON.stringify(keys.map((k) => canon(row[k])));
      const left = before.map(line).sort();
      const right = now.map((r) => line(r.row)).sort();
      if (left.length !== right.length || left.some((l, i) => l !== right[i])) wrong.push(`${table} (백업 ${left.length}줄, 지금 ${right.length}줄)`);
      rows += left.length;
    }
  } finally { await db.end(); }
  const hash = (b) => createHash('sha256').update(b).digest('hex');
  const files = data.tables['public.files'];
  for (const file of files) {
    const url = `${API}/storage/v1/object/${file.storage_bucket}/${file.storage_path.split('/').map(encodeURIComponent).join('/')}`;
    const response = await fetch(url, { headers: { authorization: `Bearer ${KEY}`, apikey: KEY } });
    if (!response.ok || hash(Buffer.from(await response.arrayBuffer())) !== hash(readFileSync(path.join(dir, 'files', file.storage_bucket, file.storage_path)))) wrong.push(`파일 ${file.storage_path}`);
  }
  if (wrong.length) throw new Error(`백업과 다른 곳이 있습니다. PC의 ERP를 그대로 쓰고 이 내용을 보내 주세요.\n- ${wrong.join('\n- ')}`);
  say(`백업과 똑같이 옮겨진 것을 확인했습니다: 표 ${Object.keys(data.tables).length}개, 기록 ${rows}줄, 첨부파일 ${files.length}개`);
}

async function load() {
  const db = await database();
  const { rows } = await db.query('select count(*)::int as n from public.profiles').finally(() => db.end());
  if (rows[0].n) return say('이미 데이터가 있어 옮겨 넣기는 건너뜁니다.');
  const name = readdirSync('transfer').filter((n) => isBackup(n) && complete(path.join('transfer', n))).sort().at(-1);
  if (!name) throw new Error('transfer 폴더에 PC에서 가져온 백업이 없습니다. PC에서 DM_ERP_nas_package를 다시 실행해 폴더째 복사하세요.');
  const dir = path.join('transfer', name);
  if (!run('restore', dir, '--overwrite')) throw new Error('백업을 넣지 못했습니다.');
  await verify(dir);
}

const SETS = ['abcdefghijkmnpqrstuvwxyz', 'ABCDEFGHJKLMNPQRSTUVWXYZ', '23456789']; // src/lib/password.ts와 같다.
function temporaryPassword() {
  for (;;) {
    const all = SETS.join('');
    const text = Array.from({ length: 16 }, () => all[randomInt(all.length)]).join('');
    if (SETS.every((set) => [...text].some((c) => set.includes(c)))) return text.match(/.{4}/g).join('-');
  }
}

/** 메일 링크로만 로그인하던 관리자는 쓸 수 있는 비밀번호가 없다(temp_password 표시가 없는 계정). 한 번 쓸 비밀번호를 만들어 report 폴더에 적는다. */
async function passwords() {
  const db = await database();
  const { rows } = await db.query(`select u.id, u.email from auth.users u join public.profiles p on p.id = u.id
    where p.role = 'admin' and p.deleted_at is null and not coalesce(u.raw_app_meta_data, '{}') ? 'temp_password' order by u.created_at`).finally(() => db.end());
  if (!rows.length) return;
  const lines = [];
  for (const user of rows) {
    const password = temporaryPassword();
    const response = await fetch(`${API}/auth/v1/admin/users/${user.id}`, { method: 'PUT', headers: { apikey: KEY, authorization: `Bearer ${KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ password, app_metadata: { temp_password: true } }) });
    if (!response.ok) throw new Error(`임시 비밀번호를 만들지 못했습니다(${response.status}).`);
    lines.push(`${user.email}\r\n임시 비밀번호: ${password}\r\n`);
  }
  writeFileSync('report/first-login.txt', `처음 로그인할 때 한 번만 씁니다. 로그인하면 본인 비밀번호로 바꾸게 됩니다. 바꾼 뒤 이 파일은 지우세요.\r\n\r\n${lines.join('\r\n')}`);
  say('임시 비밀번호를 report 폴더의 first-login.txt에 적었습니다.');
}

/** 지울 백업. 최근 30일은 모두, 그 전은 달마다 첫 백업을 1년 동안 남긴다. 가장 새 백업 7개는 언제나 남긴다. */
export function expired(names, today) {
  const sorted = names.filter(isBackup).sort();
  const day = (n) => Date.parse(`${n.slice(0, 10)}T00:00:00Z`);
  const age = (n) => (Date.parse(`${today}T00:00:00Z`) - day(n)) / 86400_000;
  const firstOfMonth = new Set(sorted.filter((n, i) => sorted.findIndex((m) => m.slice(0, 7) === n.slice(0, 7)) === i));
  return sorted.slice(0, -7).filter((n) => age(n) > 30 && !(firstOfMonth.has(n) && age(n) <= 366));
}

const seoul = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'short' }).format(new Date());
function daily() {
  const [today, time] = seoul().split(' ');
  const names = readdirSync('backups').filter((n) => isBackup(n) && complete(path.join('backups', n)));
  // 낮에는 쓰는 중이라 새벽 2시 30분에 한다. 그때 꺼져 있었으면 켜진 뒤에 바로 한다.
  if (names.some((n) => n.startsWith(today)) || (time < '02:30' && names.length)) return;
  if (!run('backup')) {
    writeFileSync('report/backup-failed.txt', `${today} ${time} 자동 백업에 실패했습니다. 이 파일을 보면 ERP를 고친 사람(Claude)에게 알려 주세요. 1시간 뒤 다시 시도합니다.\r\n`);
    return true;
  }
  rmSync('report/backup-failed.txt', { force: true });
  const all = readdirSync('backups').filter((n) => isBackup(n));
  for (const n of expired(all.filter((n) => complete(path.join('backups', n))), today)) rmSync(path.join('backups', n), { recursive: true });
  for (const n of all) if (!complete(path.join('backups', n)) && !n.startsWith(today)) rmSync(path.join('backups', n), { recursive: true });
  writeFileSync('report/last-backup.txt', `마지막 자동 백업: ${today} ${time}\r\n`);
}

async function jobs() {
  for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => process.exit(0));
  await waitForServices();
  for (;;) {
    let failed = false;
    try { failed = daily(); } catch (error) { console.error(error.message); failed = true; }
    await new Promise((r) => setTimeout(r, (failed ? 60 : 10) * 60_000));
  }
}

const commands = { setup, migrate, import: load, passwords, jobs, verify: () => verify(process.argv[3]) };
if (import.meta.main) {
  try {
    const command = commands[process.argv[2]];
    if (!command) throw new Error(`쓸 수 있는 명령: ${Object.keys(commands).join(', ')}`);
    await command();
  } catch (error) {
    console.error(`[멈춤] ${error.message}`);
    process.exitCode = 1;
  }
}
