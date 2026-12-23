import { expect, it } from 'vitest';
import { findRegister, REGISTERS } from '@/config/registers';
import { actAs, asSystem, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const add = async (menu: string, extra: Record<string, unknown> = {}) => {
  const row = { menu, title: '가상 기록', ...extra };
  const keys = Object.keys(row);
  return (await db.query(`insert into public.work_records (${keys.join(', ')}) values (${keys.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, Object.values(row))).rows[0].id as string;
};
const count = async (table: string, where = 'true') => (await db.query(`select 1 from public.${table} where ${where}`)).rowCount;
const FINISH = 'select public.finish_work($1, $2, $3, $4, $5, $6, $7) as id';

it('관리자만 읽고 쓴다', async () => {
  await actAs(users.admin);
  await add('patrol');
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect(await count('work_records')).toBe(0);
    await rejects(`insert into public.work_records (menu, title) values ('patrol', '가상')`, [], /row-level security/);
  }
});
it('민감한 메뉴는 관리자라도 지정받아야 보이고, 변경 기록에도 새지 않는다', async () => {
  await asSystem();
  const { rows } = await db.query('select m, public.work_area(m)::text as area from unnest($1::text[]) m', [Object.keys(REGISTERS)]);
  for (const { m, area } of rows) expect([m, area]).toEqual([m, findRegister(m)!.area ?? null]); // 화면 설정과 DB가 같다
  for (const [menu, area] of [['health-checks', 'health_check'], ['disputes', 'litigation'], ['director-money', 'payroll']]) {
    await actAs(users.admin);
    await rejects('insert into public.work_records (menu, title) values ($1, $2)', [menu, '가상'], /row-level security/);
    await db.query('insert into public.sensitive_grants (user_id, area) values ($1, $2)', [users.admin, area]);
    const id = await add(menu);
    const { rows: files } = await db.query(`insert into public.files (storage_bucket, storage_path, mime, size, sha256) values ('work', $1, 'application/pdf', 1, repeat('0', 64)) returning id`, [`${menu}/x.pdf`]);
    await db.query('insert into public.work_files (record_id, file_id, name) values ($1, $2, $3)', [id, files[0].id, '가상.pdf']);
    expect(await count('audit_logs', `table_name in ('work_records', 'work_files') and actor_id = '${users.admin}'`)).toBe(2);
    expect(await count('work_records', `id = '${id}'`)).toBe(1);
    await db.query('update public.sensitive_grants set deleted_at = now() where user_id = $1 and area = $2', [users.admin, area]);
    const mine = `created_by = '${users.admin}'`; // DB에 남아 있던 다른 기록은 세지 않는다
    expect(await count('work_records', mine)).toBe(0);
    expect(await count('work_files', mine)).toBe(0);
    expect(await count('audit_logs', `table_name in ('work_records', 'work_files') and actor_id = '${users.admin}'`)).toBe(0);
  }
});
it('근거 없이 완료할 수 없고, 받은 서류는 보관 위치가 있어야 한다', async () => {
  await actAs(users.admin);
  const id = await add('patrol', { due_on: '2030-01-02' });
  await rejects(`update public.work_records set status = '완료' where id = $1`, [id], /done_check/);
  await rejects(`update public.work_records set status = '완료', done_on = '2030-01-02' where id = $1`, [id], /done_check/);
  await rejects(`update public.work_records set paper = '받음' where id = $1`, [id], /place_check/);
  await rejects(FINISH, [id, '2030-01-02', '종이 서류', '', '', null, null], /place_check/);
  await rejects(`update public.work_records set menu = 'health-checks' where id = $1`, [id], /permission denied/);
  await rejects('delete from public.work_records', [], /permission denied/);
});
it('완료하면서 다음 차례를 만들고, 두 번 완료되지 않는다', async () => {
  await actAs(users.admin);
  const id = await add('patrol', { due_on: '2030-01-02', data: { result: '이상 없음' } });
  const next = (await db.query(FINISH, [id, '2030-01-02', '종이 서류', '', '안전 서류철', '2030-02-02', { hazard: '가상 위험' }])).rows[0].id;
  const row = async (key: string) => (await db.query('select status, due_on::text, paper, paper_place, data from public.work_records where id = $1', [key])).rows[0];
  expect(await row(id)).toMatchObject({ status: '완료', paper: '받음', paper_place: '안전 서류철' });
  expect(await row(next)).toEqual({ status: '예정', due_on: '2030-02-02', paper: '필요 없음', paper_place: '', data: { hazard: '가상 위험' } });
  await rejects(FINISH, [id, '2030-01-03', '직접 확인', '확인', '', null, null], /work_not_open/);
  await actAs(users.staff);
  await rejects(FINISH, [next, '2030-02-02', '직접 확인', '확인', '', null, null], /work_not_open/);
});
