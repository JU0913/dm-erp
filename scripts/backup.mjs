// 로컬 데이터 백업과 복구.
//   npm run backup                          → backups/날짜-시각/ 에 저장
//   npm run restore -- backups/날짜-시각 --overwrite   → 지금 데이터를 모두 지우고 백업 시점으로 되돌림
import { execSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { access, link, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';

if (existsSync('.env.local')) process.loadEnvFile('.env.local');
const DB_URL = process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres';
const API_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'http://127.0.0.1:54321';
// NAS에서는 같은 폴더의 컨테이너끼리만 통하는 이름(db, web)으로 부른다.
const HOSTS = process.env.ERP_NAS === '1' ? ['db', 'web'] : ['127.0.0.1', 'localhost'];
const isLocal = (url) => HOSTS.includes(new URL(url).hostname);

/** 파일을 모두 읽으려면 관리자 키가 필요하다. 저장하지 않고 실행할 때마다 로컬 Supabase에서 읽는다. */
function secretKey() {
  if (process.env.SUPABASE_SECRET_KEY) return process.env.SUPABASE_SECRET_KEY;
  const status = execSync('npx supabase status', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
  const key = status.match(/sb_secret_[\w-]+/)?.[0];
  if (!key) throw new Error('로컬 Supabase의 키를 찾지 못했습니다. npx supabase start를 먼저 실행하세요.');
  return key;
}

const quote = (name) => `"${name.replaceAll('"', '""')}"`;

async function listTables(db) {
  const { rows } = await db.query(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  return ['auth.users', 'auth.identities', ...rows.map((r) => `public.${r.table_name}`)];
}
const migrations = async (db) => (await db.query('select version from supabase_migrations.schema_migrations order by 1')).rows.map((r) => r.version);
const sqlName = (table) => table.split('.').map(quote).join('.');

/** 바로 전에 끝난 백업 폴더. 올린 파일은 바뀌지 않으므로 그 백업의 것을 다시 쓴다. */
async function lastBackup() {
  const names = existsSync('backups') ? (await readdir('backups')).sort().reverse() : [];
  return names.map((n) => path.join('backups', n)).find((d) => existsSync(path.join(d, 'data.json')));
}
/** 전에 받아 둔 파일이면 디스크를 더 쓰지 않게 같은 파일로 잇는다. 이을 수 없으면 false. */
const reuse = async (from, to) => { try { await link(from, to); return true; } catch { return false; } };

async function backup(db, storage) {
  const before = await lastBackup();
  const now = new Date();
  const stamp = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul', dateStyle: 'short', timeStyle: 'medium' }).format(now).replace(' ', '-').replaceAll(':', '');
  const dir = path.join('backups', stamp);
  await mkdir(dir, { recursive: true });

  await db.query('begin isolation level repeatable read read only');
  const tables = {};
  for (const table of await listTables(db)) {
    tables[table] = (await db.query(`select to_jsonb(t) as row from ${sqlName(table)} t`)).rows.map((r) => r.row);
  }
  const data = { createdAt: now.toISOString(), migrations: await migrations(db), tables };
  await db.query('commit');

  for (const file of tables['public.files']) {
    const target = path.join(dir, 'files', file.storage_bucket, file.storage_path);
    await mkdir(path.dirname(target), { recursive: true });
    if (before && await reuse(path.join(before, 'files', file.storage_bucket, file.storage_path), target)) continue;
    const { data: blob, error } = await storage.from(file.storage_bucket).download(file.storage_path);
    if (error) throw new Error(`파일을 받지 못했습니다: ${file.storage_path} (${error.message})`);
    await writeFile(target, Buffer.from(await blob.arrayBuffer()));
  }
  // 파일까지 모두 받은 뒤에 쓴다. data.json이 있으면 완전한 백업이다.
  await writeFile(path.join(dir, 'data.json'), JSON.stringify(data));
  console.log(`백업했습니다: ${path.resolve(dir)}`);
  console.log(`문서 ${tables['public.documents'].length}건, 파일 ${tables['public.files'].length}개, 사용자 ${tables['public.profiles'].length}명`);
  console.log('회사 정보가 들어 있습니다. 접근이 제한된 곳에 폴더째 보관하세요.');
}

async function restore(db, storage, dir) {
  const data = JSON.parse(await readFile(path.join(dir, 'data.json'), 'utf8'));
  const applied = await migrations(db);
  const missing = data.migrations.filter((v) => !applied.includes(v));
  if (missing.length) throw new Error(`DB가 백업보다 오래된 버전입니다. 최신 코드에서 npx supabase migration up을 먼저 실행하세요. (${missing.join(', ')})`);

  // 파일을 먼저 확인하고 올려서, 빠진 파일이 있으면 DB를 건드리지 않고 멈춘다.
  // 교육자료가 크므로 한꺼번에 읽지 않고 하나씩 올린다.
  const files = data.tables['public.files'].map((f) => ({ ...f, from: path.join(dir, 'files', f.storage_bucket, f.storage_path) }));
  await Promise.all(files.map((f) => access(f.from)));
  for (const file of files) {
    const { error } = await storage.from(file.storage_bucket).upload(file.storage_path, await readFile(file.from), { contentType: file.mime, upsert: true });
    if (error) throw new Error(`파일을 올리지 못했습니다: ${file.storage_path} (${error.message})`);
  }

  await db.query('begin');
  try {
    await db.query('set local session_replication_role = replica'); // 트리거를 끄고 기록을 그대로 되돌린다.
    const tables = await listTables(db);
    for (const table of tables) if (table in data.tables) await db.query(`delete from ${sqlName(table)}`);
    for (const table of tables) {
      if (!data.tables[table]?.length) continue;
      const [schema, name] = table.split('.');
      const { rows } = await db.query(
        `select column_name from information_schema.columns where table_schema = $1 and table_name = $2 and is_generated = 'NEVER'`, [schema, name]);
      const columns = rows.map((r) => r.column_name).filter((c) => c in data.tables[table][0]).map(quote).join(', ');
      await db.query(
        `insert into ${sqlName(table)} (${columns}) overriding system value select ${columns} from jsonb_populate_recordset(null::${sqlName(table)}, $1::jsonb)`,
        [JSON.stringify(data.tables[table])]);
    }
    await db.query(`select setval(pg_get_serial_sequence('public.audit_logs', 'id'), coalesce((select max(id) from public.audit_logs), 0) + 1, false)`);
    await db.query('commit');
  } catch (error) {
    await db.query('rollback');
    throw error;
  }
  console.log(`${data.createdAt} 백업으로 되돌렸습니다. 로그인은 다시 해야 할 수 있습니다.`);
}

const [command, dir, flag] = process.argv.slice(2);
const db = new pg.Client({ connectionString: DB_URL });
try {
  if (!isLocal(DB_URL) || !isLocal(API_URL)) throw new Error('로컬 Supabase에서만 쓸 수 있습니다.');
  if (command === 'restore' && (!dir || flag !== '--overwrite')) {
    throw new Error('지금 데이터를 모두 지우고 백업으로 되돌립니다. 계속하려면: npm run restore -- backups/폴더이름 --overwrite');
  }
  await db.connect();
  const { storage } = createClient(API_URL, secretKey(), { auth: { persistSession: false } });
  if (command === 'backup') await backup(db, storage);
  else if (command === 'restore') await restore(db, storage, dir);
  else throw new Error('backup 또는 restore를 지정하세요.');
} catch (error) {
  console.error(error.code === 'ECONNREFUSED' ? '로컬 Supabase가 꺼져 있습니다. npx supabase start를 먼저 실행하세요.' : error.message);
  process.exitCode = 1;
} finally {
  await db.end().catch(() => {});
}
