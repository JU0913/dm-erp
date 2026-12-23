import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const TABLES = ['training_courses', 'training_targets', 'training_sessions'];
const add = `insert into public.training_sessions (course_id, status, held_on, starts_at, ends_at, minutes, method, attendees)
  select id, 'done', '2027-01-08', $1, $2, $3, $4, '[]' from public.training_courses where code = 'safety'`;

it('관리자만 보고 고친다', async () => {
  await actAs(users.admin);
  await db.query(add, ['16:00', '18:00', 120, '집합교육']);
  const { rows } = await db.query(`insert into public.employees (name, hired_on) values ('가상교육', '2026-01-02') returning id`);
  await db.query(`insert into public.training_targets (id, work_kind) values ($1, '현장직')`, [rows[0].id]);
  await db.query(`update public.training_courses set plan_month = 5 where code = 'privacy'`);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    for (const table of TABLES) expect((await db.query(`select 1 from public.${table}`)).rowCount).toBe(0);
    expect((await db.query(`update public.training_courses set is_active = false`)).rowCount).toBe(0);
    await rejects(`insert into public.training_targets (id, work_kind) values ($1, '현장직')`, [rows[0].id], /row-level security/);
  }
});
it('시간이 맞지 않는 기록과 삭제, 법정 기준 문구 변경을 막는다', async () => {
  await actAs(users.admin);
  await rejects(add, ['16:00', '18:00', 121, '집합교육'], /hours_valid/);
  await rejects(add, ['18:00', '16:00', 60, '집합교육'], /hours_valid/);
  await rejects(add, ['06:00', '20:00', 720, '집합교육'], /minutes_check/);
  await rejects(add, ['16:00', '18:00', 120, '자료 배포'], /handout_valid/);
  await rejects('delete from public.training_sessions', [], /permission denied/);
  await rejects(`update public.training_courses set law = '바꿈'`, [], /permission denied/);
});
