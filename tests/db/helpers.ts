import { randomUUID } from 'node:crypto';
import { Client } from 'pg';
import { afterAll, afterEach, beforeAll, beforeEach, expect } from 'vitest';

// 로컬 Supabase의 실제 DB에서 확인한다. 모든 테스트는 롤백되어 데이터를 남기지 않는다.
export const db = new Client({
  connectionString: process.env.SUPABASE_DB_URL ?? 'postgresql://postgres:postgres@127.0.0.1:54322/postgres',
});

export type Role = 'admin' | 'manager' | 'staff';
export const users = {} as Record<Role, string>;

export async function signUp(email: string) {
  const id = randomUUID();
  await db.query('insert into auth.users (id, email) values ($1, $2)', [id, email]);
  return id;
}

export async function invite(email: string, role: Role) {
  await db.query('insert into public.allowed_emails (email, role) values ($1, $2)', [email, role]);
}

/** 이후 쿼리를 해당 사용자의 로그인 세션으로 실행한다. */
export async function actAs(id: string) {
  await db.query('reset role');
  await db.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify({ sub: id, role: 'authenticated' })]);
  await db.query('set local role authenticated');
}

export async function asSystem() {
  await db.query('reset role');
  await db.query(`select set_config('request.jwt.claims', '', true)`);
}

/** 실패가 예상되는 쿼리. savepoint로 감싸 트랜잭션을 계속 쓸 수 있게 한다. */
export async function rejects(sql: string, params: unknown[], message: RegExp) {
  await db.query('savepoint s');
  await expect(db.query(sql, params)).rejects.toThrow(message);
  await db.query('rollback to savepoint s');
}

export function setupRoles() {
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
}
