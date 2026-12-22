import { beforeEach, describe, expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();

const save = async (rows: object[]) => (await db.query('select public.save_employees($1) as id', [JSON.stringify(rows)])).rows.map((r) => r.id as string);
const grant = (user: string) => db.query(`insert into public.sensitive_grants (user_id, area) values ($1, 'payroll')`, [user]);
const pay = (id: string, on: string, amount: number) => db.query(
  'insert into public.employee_pay (employee_id, effective_from, base_pay) values ($1, $2, $3)', [id, on, amount]);
const count = async (table: string, id: string) => (await db.query(`select 1 from public.${table} where id = $1`, [id])).rowCount;

let employee: string;
beforeEach(async () => {
  await actAs(users.admin);
  [employee] = await save([{ name: '가상직원', hired_on: '2020-01-01', user_id: users.staff, birth: '1990-01-01', address: '가상 주소' }]);
});

describe('직원 정보 권한', () => {
  it('직원은 본인 기본정보만 보고, 개인정보와 다른 직원은 볼 수 없다', async () => {
    const [other] = await save([{ name: '가상다른직원', hired_on: '2020-01-01' }]);
    expect(await count('employee_private', employee)).toBe(1);
    await actAs(users.staff);
    expect(await count('employees', employee)).toBe(1);
    expect(await count('employees', other)).toBe(0);
    expect(await count('employee_private', employee)).toBe(0);
    await actAs(users.manager);
    expect(await count('employees', employee)).toBe(0);
  });
  it('관리자만 등록·수정한다', async () => {
    await actAs(users.staff);
    await rejects('select public.save_employees($1)', [JSON.stringify([{ name: '가상', hired_on: '2020-01-01' }])], /row-level security/);
    await rejects('select public.save_employees($1)', [JSON.stringify([{ id: employee, name: '바꿈', hired_on: '2020-01-01' }])], /employee_not_found/);
  });
  it('여러 명 중 한 명이라도 잘못되면 아무도 저장되지 않는다', async () => {
    await rejects('select public.save_employees($1)',
      [JSON.stringify([{ name: '가상새직원', hired_on: '2021-01-01' }, { name: '가상직원', hired_on: '2020-01-01' }])], /employees_name_hired_key/);
    expect((await db.query(`select 1 from public.employees where name = '가상새직원'`)).rowCount).toBe(0);
  });
});

describe('급여와 계좌', () => {
  it('관리자라도 지정받지 않으면 보거나 넣을 수 없고, 변경 기록에도 보이지 않는다', async () => {
    await rejects('insert into public.employee_pay (employee_id, effective_from, base_pay) values ($1, $2, 1)', [employee, '2026-01-01'], /row-level security/);
    await rejects('insert into public.employee_payroll (id) values ($1)', [employee], /row-level security/);
    await db.query('savepoint before_grant');
    await grant(users.admin);
    await pay(employee, '2026-01-01', 3000000);
    await db.query(`insert into public.employee_payroll (id, account_no) values ($1, '000-000-000')`, [employee]);
    const logs = async () => (await db.query(`select 1 from public.audit_logs where table_name in ('employee_pay', 'employee_payroll') and row_id = $1 or after ->> 'employee_id' = $1`, [employee])).rowCount;
    expect(await logs()).toBe(2);
    await db.query(`update public.sensitive_grants set deleted_at = now() where user_id = $1`, [users.admin]);
    expect((await db.query('select 1 from public.employee_pay where employee_id = $1', [employee])).rowCount).toBe(0);
    expect(await count('employee_payroll', employee)).toBe(0);
    expect(await logs()).toBe(0);
  });
  it('직원 본인도 급여를 볼 수 없고, 스스로 권한을 줄 수 없다', async () => {
    await grant(users.admin);
    await pay(employee, '2026-01-01', 3000000);
    await grant(users.manager); // 역할이 내려갔는데 지정이 남은 경우
    for (const role of ['manager', 'staff'] as const) {
      await actAs(users[role]);
      expect((await db.query('select 1 from public.employee_pay')).rowCount).toBe(0);
    }
    await rejects(`insert into public.sensitive_grants (user_id, area) values ($1, 'payroll')`, [users.staff], /row-level security/);
  });
  it('급여는 덮어쓸 수 없고, 같은 적용일은 대체되며 기록이 남는다', async () => {
    await grant(users.admin);
    await pay(employee, '2026-01-01', 1);
    await pay(employee, '2026-01-01', 2);
    const { rows } = await db.query('select base_pay::int, deleted_at is null as active from public.employee_pay where employee_id = $1 order by base_pay', [employee]);
    expect(rows).toEqual([{ base_pay: 1, active: false }, { base_pay: 2, active: true }]);
    await rejects('update public.employee_pay set base_pay = 9', [], /permission denied/);
  });
  it('정산 완료에는 정산일이 필요하다', async () => {
    await grant(users.admin);
    await rejects(`insert into public.employee_payroll (id, severance_status) values ($1, '정산 완료')`, [employee], /severance_check/);
  });
});

it('주민등록번호 컬럼이 없다', async () => {
  const { rows } = await db.query(`select table_name, column_name from information_schema.columns where table_schema = 'public' and column_name ~* 'resident|rrn|jumin|ssn'`);
  expect(rows).toEqual([]);
});
