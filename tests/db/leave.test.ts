import { beforeEach, expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();

let mine: string;
let other: string;
const save = async (rows: object[], overwrite = true) => (await db.query('select public.save_leave_entries($1, $2) as n', [JSON.stringify(rows), overwrite])).rows[0].n;
const entry = (employee_id: string, work_date: string, code: string | null) => ({ employee_id, work_date, code });
const active = async () => (await db.query(`select code from public.leave_entries where deleted_at is null and employee_id = any($1) order by work_date`, [[mine, other]])).rows.map((r) => r.code);
const logs = async () => (await db.query(`select action, after from public.audit_logs where table_name = 'leave_entries' and actor_id = $1 order by id`, [users.admin])).rows;

beforeEach(async () => {
  await actAs(users.admin);
  const { rows } = await db.query('select public.save_employees($1) as id', [JSON.stringify([
    { name: '가상연차직원', hired_on: '2020-01-01', user_id: users.staff }, { name: '가상연차동료', hired_on: '2020-01-01' }])]);
  [mine, other] = rows.map((r) => r.id);
});

it('직원은 본인 기록과 부여 일수만 보고 바꿀 수 없다', async () => {
  await save([entry(mine, '2027-01-08', '조'), entry(other, '2027-01-08', '연')]);
  await db.query('insert into public.leave_grants (employee_id, year, regular) values ($1, 2027, 15), ($2, 2027, 15)', [mine, other]);
  await actAs(users.staff);
  expect(await active()).toEqual(['조']);
  expect((await db.query('select employee_id from public.leave_grants')).rows).toEqual([{ employee_id: mine }]);
  await rejects('select public.save_leave_entries($1, true)', [JSON.stringify([entry(mine, '2027-01-11', '연')])], /row-level security/);
  expect((await db.query(`update public.leave_grants set regular = 99`)).rowCount).toBe(0);
  expect((await db.query(`update public.leave_entries set code = '연'`)).rowCount).toBe(0);
  await rejects(`insert into public.holidays (day, name) values ('2027-01-04', '가상')`, [], /row-level security/);
  await rejects(`insert into public.leave_rules (year, early_leave_days) values (2027, 0)`, [], /row-level security/);
  await actAs(users.manager);
  expect(await active()).toEqual([]);
});

it('배정은 이미 적힌 날을 바꾸지 않고, 직접 고치면 바뀐다', async () => {
  await save([entry(mine, '2027-01-08', '연')]);
  expect(await save([entry(mine, '2027-01-08', '조'), entry(mine, '2027-01-15', '조')], false)).toBe(1);
  expect(await active()).toEqual(['연', '조']);
  expect(await save([entry(mine, '2027-01-08', '반'), entry(mine, '2027-01-15', null)])).toBe(2);
  expect(await active()).toEqual(['반']);
  await save([entry(mine, '2027-01-15', '연')]); // 지운 날에 다시 적을 수 있다
  expect(await active()).toEqual(['반', '연']);
});

it('저장 한 번이 변경 기록 한 줄이고, 바뀐 내용이 모두 남는다', async () => {
  await save([entry(mine, '2027-01-08', '조'), entry(other, '2027-01-08', '조')]);
  await save([entry(mine, '2027-01-08', '연')]);
  await save([entry(mine, '2027-01-08', null)]);
  await save([entry(mine, '2027-01-08', null)]); // 바뀐 것이 없으면 남기지 않는다
  const rows = await logs();
  expect(rows.map((r) => [r.action, r.after.changes.length])).toEqual([['insert', 2], ['update', 1], ['update', 1]]);
  expect(rows[1].after.changes[0]).toMatchObject({ name: '가상연차직원', work_date: '2027-01-08', from: '조', to: '연' });
  expect(rows[2].after.changes[0]).toMatchObject({ from: '연', to: null });
});

it('잘못된 값과 삭제를 막는다', async () => {
  await rejects('select public.save_leave_entries($1, true)', [JSON.stringify([entry(mine, '2027-01-08', '출')])], /code_check/);
  await rejects('insert into public.leave_rules (year, early_leave_days) values (2099, 0.5)', [], /early_leave_days_check/);
  await rejects('delete from public.leave_entries', [], /permission denied/);
  await rejects('delete from public.leave_grants', [], /permission denied/);
});

it('2027년 공휴일 24일이 들어 있고 모두가 볼 수 있다', async () => {
  await actAs(users.staff);
  const { rows } = await db.query(`select count(*)::int as n from public.holidays where day between '2027-01-01' and '2027-12-31' and deleted_at is null and created_by is null`);
  expect(rows[0].n).toBe(24);
});
