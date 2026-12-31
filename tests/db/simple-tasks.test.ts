import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
it('되풀이되는 할 일은 관리자만 보고 쓰며, 변경 기록이 남는다', async () => {
  await actAs(users.admin);
  const { rows } = await db.query(`insert into public.task_repeats (title, every, start_on) values ('가상 보고', 'week', '2026-12-31') returning id`);
  await db.query(`update public.task_repeats set ended_on = '2027-01-01' where id = $1`, [rows[0].id]);
  await rejects(`insert into public.task_repeats (title, every, start_on) values ('가상', 'day', '2026-12-31')`, [], /check/);
  await rejects(`update public.task_repeats set start_on = '2027-01-01'`, [], /permission denied/);
  expect((await db.query(`select 1 from public.audit_logs where table_name = 'task_repeats' and coalesce(after ->> 'id', before ->> 'id') = $1`, [rows[0].id])).rowCount).toBe(2);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.task_repeats')).rowCount).toBe(0);
    await rejects(`insert into public.task_repeats (title, every, start_on) values ('가상', 'week', '2026-12-31')`, [], /row-level security/);
  }
});
it('같은 회차는 한 번만 끝낼 수 있다', async () => {
  await actAs(users.admin);
  const add = `insert into public.tasks (source_key, title, due_on, status, done_on, simple) values ('repeat:11111111-1111-4111-8111-111111111111:2026-12-31', '가상', '2026-12-31', 'done', '2026-12-31', true)`;
  await db.query(add);
  await rejects(add, [], /tasks_source_key/);
});
