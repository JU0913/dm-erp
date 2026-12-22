// 로컬 Supabase의 실제 DB에서 역할별 권한을 확인한다. 모든 테스트는 롤백되어 데이터를 남기지 않는다.
import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const db = new Client({
  connectionString: process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
});

type Role = 'admin' | 'manager' | 'staff';
const users = {} as Record<Role, string>;

async function signUp(email: string) {
  const id = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  return id;
}

async function invite(email: string, role: Role) {
  await db.query('insert into public.allowed_emails (email, role) values ($1, $2)', [email, role]);
}

/** 이후 쿼리를 해당 사용자의 로그인 세션으로 실행한다. */
async function actAs(id: string) {
  await db.query('reset role');
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await db.query('set local role authenticated');
}

async function asSystem() {
  await db.query('reset role');
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}

/** 실패가 예상되는 쿼리. savepoint로 감싸 트랜잭션을 계속 쓸 수 있게 한다. */
async function rejects(sql: string, params: unknown[], message: RegExp) {
  await db.query('savepoint s');
  await expect(db.query(sql, params)).rejects.toThrow(message);
  await db.query('rollback to savepoint s');
}

beforeAll(() => db.connect());
afterAll(() => db.end());

beforeEach(async () => {
  await db.query('begin');
  // 기존 계정의 영향을 받지 않도록 이 트랜잭션 안에서만 비운다.
  await db.query('delete from auth.users');
  for (const role of ['admin', 'manager', 'staff'] as const) {
    const email = `t-${role}@example.test`;
    await invite(email, role);
    users[role] = await signUp(email);
  }
});
afterEach(() => db.query('rollback'));

describe('가입', () => {
  it('초대된 역할로 프로필이 만들어진다', async () => {
    const { rows } = await db.query('select role from public.profiles where id = $1', [users.manager]);
    expect(rows).toEqual([{ role: 'manager' }]);
  });
  it('초대되지 않은 이메일은 막힌다', async () => {
    await rejects('insert into auth.users (id, email) values ($1, $2)', [randomUUID(), 'nobody@example.test'], /not_invited/);
  });
  it('취소된 초대는 막힌다', async () => {
    await invite('gone@example.test', 'staff');
    await db.query(`update public.allowed_emails set deleted_at = now() where email = 'gone@example.test'`);
    await rejects('insert into auth.users (id, email) values ($1, $2)', [randomUUID(), 'gone@example.test'], /not_invited/);
  });
});

describe('조회 권한', () => {
  it.each([['admin', 3], ['manager', 1], ['staff', 1]] as const)('%s가 보는 프로필은 %i개', async (role, count) => {
    await actAs(users[role]);
    expect((await db.query('select id from public.profiles')).rowCount).toBe(count);
  });
  it.each(['manager', 'staff'] as const)('%s는 초대 명단과 변경 기록을 볼 수 없다', async (role) => {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.allowed_emails')).rowCount).toBe(0);
    expect((await db.query('select 1 from public.audit_logs')).rowCount).toBe(0);
  });
  it('로그인하지 않으면 어떤 테이블도 읽을 수 없다', async () => {
    await db.query('set local role anon');
    for (const table of ['profiles', 'allowed_emails', 'sensitive_grants', 'audit_logs']) {
      await rejects(`select 1 from public.${table}`, [], /permission denied/);
    }
  });
});

describe('수정 권한', () => {
  it.each(['manager', 'staff'] as const)('%s는 자기 역할을 올릴 수 없다', async (role) => {
    await actAs(users[role]);
    const { rowCount } = await db.query(`update public.profiles set role = 'admin' where id = $1`, [users[role]]);
    expect(rowCount).toBe(0);
  });
  it.each(['manager', 'staff'] as const)('%s는 초대하거나 민감 권한을 줄 수 없다', async (role) => {
    await actAs(users[role]);
    await rejects(`insert into public.allowed_emails (email) values ('x@example.test')`, [], /row-level security/);
    await rejects(`insert into public.sensitive_grants (user_id, area) values ($1, 'payroll')`, [users[role]], /row-level security/);
  });
  it('admin은 초대하고 역할을 바꿀 수 있다', async () => {
    await actAs(users.admin);
    await db.query(`insert into public.allowed_emails (email, role) values ('new@example.test', 'staff')`);
    const { rowCount } = await db.query(`update public.profiles set role = 'manager' where id = $1`, [users.staff]);
    expect(rowCount).toBe(1);
  });
  it('admin도 자기 자신의 admin은 해제할 수 없다', async () => {
    await actAs(users.admin);
    await rejects(`update public.profiles set role = 'staff' where id = $1`, [users.admin], /cannot_demote_self/);
    await rejects('update public.profiles set deleted_at = now() where id = $1', [users.admin], /cannot_demote_self/);
  });
  it('마지막 admin은 시스템에서도 해제할 수 없다', async () => {
    await rejects(`update public.profiles set role = 'staff' where id = $1`, [users.admin], /last_admin/);
  });
  it('행을 완전히 삭제할 수 없다', async () => {
    await actAs(users.admin);
    await rejects('delete from public.profiles', [], /permission denied/);
    await rejects('delete from public.allowed_emails', [], /permission denied/);
  });
});

describe('사용 중지된 계정', () => {
  it('admin 권한을 잃는다', async () => {
    await db.query(`update public.profiles set role = 'admin' where id = $1`, [users.staff]);
    await db.query('update public.profiles set deleted_at = now() where id = $1', [users.staff]);
    await actAs(users.staff);
    expect((await db.query('select 1 from public.audit_logs')).rowCount).toBe(0);
    expect((await db.query(`select public.has_role('admin') as ok`)).rows[0].ok).toBe(false);
  });
});

describe('민감 영역', () => {
  it('지정된 영역만 허용되고, admin도 지정이 필요하다', async () => {
    await actAs(users.admin);
    await db.query(`insert into public.sensitive_grants (user_id, area) values ($1, 'payroll')`, [users.manager]);
    expect((await db.query(`select public.has_grant('payroll') as ok`)).rows[0].ok).toBe(false);
    await actAs(users.manager);
    const { rows } = await db.query(`select public.has_grant('payroll') as payroll, public.has_grant('litigation') as litigation`);
    expect(rows[0]).toEqual({ payroll: true, litigation: false });
  });
});

describe('변경 기록', () => {
  it('누가 무엇을 바꿨는지 남는다', async () => {
    await actAs(users.admin);
    await db.query(`update public.profiles set role = 'manager' where id = $1`, [users.staff]);
    const { rows } = await db.query(
      `select actor_email, action, before ->> 'role' as before, after ->> 'role' as after
       from public.audit_logs where row_id = $1 and action = 'update'`, [users.staff]);
    expect(rows).toEqual([{ actor_email: 't-admin@example.test', action: 'update', before: 'staff', after: 'manager' }]);
  });
  it('admin도 시스템도 고치거나 지울 수 없다', async () => {
    await actAs(users.admin);
    await rejects('update public.audit_logs set actor_email = null', [], /permission denied/);
    await rejects('delete from public.audit_logs', [], /permission denied/);
    await asSystem();
    await rejects('delete from public.audit_logs', [], /audit_logs_immutable/);
    await rejects('truncate public.audit_logs', [], /audit_logs_immutable/);
  });
});
