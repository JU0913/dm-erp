import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const add = (title: string) => db.query<{ n: number }>('select public.add_tbm_days($1) as n', [JSON.stringify([{ title, due_on: '2040-01-02', data: { hazard: '가상' } }])]).then((r) => r.rows[0].n);
it('TBM 자동 등록은 빈 날에 한 번만 넣고, 지운 날에는 다시 넣지 않는다', async () => {
  await actAs(users.admin);
  expect([await add('주제 1'), await add('주제 2')]).toEqual([1, 0]);
  await db.query(`update public.work_records set deleted_at = now() where menu = 'tbm' and due_on = '2040-01-02'`);
  expect(await add('주제 3')).toBe(0);
  await actAs(users.staff);
  await rejects('select public.add_tbm_days($1)', [JSON.stringify([{ title: '직원', due_on: '2040-01-03', data: {} }])], /row-level security/);
});
it('처음 채운 주제는 요일마다 있고 꼭 적을 칸이 차 있다', async () => {
  await actAs(users.admin);
  const { rows } = await db.query<{ data: Record<string, string> }>(`select data from public.work_records where menu = 'tbm-topics' and deleted_at is null`);
  for (const d of ['월', '화', '수', '목', '금']) expect(rows.filter((r) => r.data.weekday === d && r.data.season === '늘').length).toBeGreaterThanOrEqual(8);
  for (const r of rows) for (const k of ['category', 'hazard', 'action', 'checks']) expect(r.data[k]).toBeTruthy();
});
