import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const ADD = `insert into public.accidents (victim, occurred_on, description, claim) values ('가상사고', $1, '가상 내용', $2) returning id`;
const grant = () => db.query(`insert into public.sensitive_grants (user_id, area) values ($1, 'accident')`, [users.admin]);
const years = async () => (await db.query('select year, count from public.accident_years() where year >= 2090')).rows;

it('지정받은 관리자만 보고, 다른 관리자는 건수만 안다', async () => {
  await actAs(users.admin);
  await rejects(ADD, ['2090-03-02', '승인'], /row-level security/);
  await grant();
  await db.query(ADD, ['2090-03-02', '승인']);
  await db.query(ADD, ['2090-04-02', '신청 전']);
  await db.query(ADD, ['2090-05-02', '불승인']);
  expect(await years()).toEqual([{ year: 2090, count: 2 }]);
  const logs = `select 1 from public.audit_logs where table_name = 'accidents' and after ->> 'victim' = '가상사고'`;
  expect((await db.query(logs)).rowCount).toBeGreaterThanOrEqual(3);
  await rejects('delete from public.accidents', [], /permission denied/);
  await db.query('update public.sensitive_grants set deleted_at = now() where user_id = $1', [users.admin]);
  expect((await db.query('select 1 from public.accidents')).rowCount).toBe(0);
  expect((await db.query(logs)).rowCount).toBe(0);
  expect(await years()).toEqual([{ year: 2090, count: 2 }]);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.accidents')).rowCount).toBe(0);
    expect(await years()).toEqual([]);
  }
});

it('산재를 적으면 다음 해 교육시간 감면이 꺼지고 다시 켤 수 없다', async () => {
  await actAs(users.admin);
  await grant();
  await db.query('insert into public.training_years (year, no_accident) values (2091, true), (2092, true)');
  const { rows } = await db.query(ADD, ['2090-03-02', '심사 중']);
  const read = async () => (await db.query('select year, no_accident from public.training_years where year in (2091, 2092) order by year')).rows.map((r) => r.no_accident);
  expect(await read()).toEqual([false, true]);
  const on = 'update public.training_years set no_accident = true where year = 2091';
  await rejects(on, [], /accident_recorded/);
  await db.query(`update public.accidents set claim = '불승인' where id = $1`, [rows[0].id]);
  await db.query(on);
  await db.query(`update public.accidents set claim = '승인' where id = $1`, [rows[0].id]);
  expect(await read()).toEqual([false, true]);
});
