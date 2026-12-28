import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
it('주차증 신청서는 관리자만 보고 쓰며, 한 달에 하나다', async () => {
  const INSERT = `insert into public.parking_requests (month, request) values ($1, '{}')`;
  await actAs(users.admin);
  await db.query(INSERT, ['2099-01']);
  await rejects(INSERT, ['2099-01'], /parking_requests_month_key/);
  await rejects(INSERT, ['2099-13'], /check/);
  await rejects('delete from public.parking_requests', [], /permission denied/);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.parking_requests')).rowCount).toBe(0);
    expect((await db.query(`update public.parking_requests set request = '{}'`)).rowCount).toBe(0);
    await rejects(INSERT, ['2099-02'], /row-level security/);
    expect((await db.query('select 1 from public.parking_forms')).rowCount).toBe(0);
  }
});
it('호수별 대수와 요금도 관리자만 고친다', async () => {
  const INSERT = `insert into public.parking_units (name, fee, quota) values ($1, 1000, 1)`;
  await actAs(users.admin);
  await db.query(INSERT, ['가상1호']);
  await rejects(INSERT, ['가상1호'], /parking_units_name_key/);
  await rejects(`update public.parking_units set until_month = '12월'`, [], /check/);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.parking_units')).rowCount).toBe(0);
    await rejects(INSERT, ['가상2호'], /row-level security/);
  }
});
