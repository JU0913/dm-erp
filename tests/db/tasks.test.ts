import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const add = (key: string | null, status: string, done: string | null) => db.query(
  `insert into public.tasks (source_key, title, due_on, status, done_on) values ($1, '가상 할 일', '2027-01-01', $2, $3)`, [key, status, done]);

it('관리자만 보고 고친다', async () => {
  await actAs(users.admin);
  await add(null, 'open', null);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.tasks')).rowCount).toBe(0);
    expect((await db.query(`update public.tasks set title = '바꿈'`)).rowCount).toBe(0);
    await rejects(`insert into public.tasks (title, due_on) values ('가상', '2027-01-01')`, [], /row-level security/);
  }
});
it('같은 기한은 한 번만 처리되고, 취소하면 다시 처리할 수 있다', async () => {
  await actAs(users.admin);
  await add('leave:t:1', 'done', '2027-01-01');
  await db.query('savepoint s');
  await expect(add('leave:t:1', 'done', '2027-01-01')).rejects.toThrow(/tasks_source_key/);
  await db.query('rollback to savepoint s');
  await db.query(`update public.tasks set deleted_at = now() where source_key = 'leave:t:1'`);
  await add('leave:t:1', 'skipped', '2027-01-01');
  await rejects(`insert into public.tasks (title, due_on, status) values ('가상', '2027-01-01', 'done')`, [], /tasks_done_check/);
  await rejects('delete from public.tasks', [], /permission denied/);
});
