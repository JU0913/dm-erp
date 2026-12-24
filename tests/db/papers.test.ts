import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const REGISTER = 'select public.register_employee($1, $2, $3, $4) as id';
const item = JSON.stringify({ name: '가상등록', hired_on: '2030-01-02' });
const contract = JSON.stringify({ contract_type: '정규직(기간 없음)', signed_on: '2030-01-02' });
const pay = JSON.stringify({ base_pay: 1000 });
const grant = (area: string) => db.query('insert into public.sensitive_grants (user_id, area) values ($1, $2)', [users.admin, area]);
const count = async (table: string) => (await db.query(`select 1 from public.${table}`)).rowCount;

it('직원, 근로계약서, 급여, 계좌를 한 번에 저장하고, 권한이 없으면 모두 취소된다', async () => {
  await actAs(users.admin);
  await rejects(REGISTER, [item, contract, null, null], /row-level security/);
  await grant('labor_contract');
  await rejects(REGISTER, [item, contract, pay, null], /row-level security/);
  expect((await db.query(`select 1 from public.employees where name = '가상등록'`)).rowCount).toBe(0);
  await grant('payroll');
  const { id } = (await db.query(REGISTER, [item, contract, pay, JSON.stringify({ account_no: '000-000' })])).rows[0];
  const read = async (table: string, columns: string, key: string) => (await db.query(`select ${columns} from public.${table} where ${key} = $1`, [id])).rows[0];
  expect(await read('employee_papers', 'start_on::text, kind', 'employee_id')).toEqual({ start_on: '2030-01-02', kind: 'contract' });
  expect(await read('employee_pay', 'base_pay::int, effective_from::text', 'employee_id')).toEqual({ base_pay: 1000, effective_from: '2030-01-02' });
  expect(await read('employee_payroll', 'severance_status', 'id')).toEqual({ severance_status: '정산 전' });
  await rejects(`insert into public.employee_papers (employee_id, kind, contract_type, start_on) values ($1, 'contract', '계약직(기간 있음)', '2030-01-02')`, [id], /shape_check/);
  await rejects(`insert into public.employee_papers (employee_id, kind, reason) values ($1, 'resign', '본인 사정')`, [id], /shape_check/);
  const logs = `select 1 from public.audit_logs where table_name = 'employee_papers' and actor_id = $1`;
  expect((await db.query(logs, [users.admin])).rowCount).toBe(1);
  await db.query(`update public.sensitive_grants set deleted_at = now() where user_id = $1 and area = 'labor_contract'`, [users.admin]);
  expect(await count('employee_papers')).toBe(0);
  expect((await db.query(logs, [users.admin])).rowCount).toBe(0);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect(await count('employee_papers')).toBe(0);
    await rejects(REGISTER, [item, null, null, null], /row-level security/);
  }
});
it('일정은 처리할 수 없고, 휴일근무와 근태를 적을 수 있다', async () => {
  await actAs(users.admin);
  const { rows } = await db.query(`insert into public.tasks (title, kind, start_on, due_on, at_time) values ('가상 방문', 'event', '2030-01-02', '2030-01-02', '09:00') returning id`);
  await rejects(`update public.tasks set status = 'done', done_on = '2030-01-02' where id = $1`, [rows[0].id], /tasks_event_check/);
  const { id } = (await db.query(REGISTER, [item, null, null, null])).rows[0];
  await db.query('select public.save_leave_entries($1, true)', [JSON.stringify(['지', '퇴', '외', '휴'].map((code, i) => ({ employee_id: id, work_date: `2030-01-0${i + 2}`, code })))]);
  await rejects('select public.save_leave_entries($1, true)', [JSON.stringify([{ employee_id: id, work_date: '2030-01-09', code: '모' }])], /code_check/);
});
