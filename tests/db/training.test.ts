import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const TABLES = ['training_courses', 'training_targets', 'training_sessions', 'training_plans', 'training_years'];
const add = `insert into public.training_sessions (course_id, status, held_on, starts_at, ends_at, minutes, method, attendees)
  select id, 'done', '2027-01-08', $1, $2, $3, $4, '[]' from public.training_courses where code = 'safety'`;
const PLAN = `select public.save_training_plans(jsonb_agg(jsonb_build_object('course_id', id, 'slot', '2027-01', 'field_minutes', 240, 'place', '', 'instructor', '', 'content', '', 'materials', '', 'skipped', false)))
  from public.training_courses where code = 'safety'`;

it('관리자만 보고 고친다', async () => {
  await actAs(users.admin);
  await db.query(add, ['16:00', '18:00', 120, '집합교육']);
  const { rows } = await db.query(`insert into public.employees (name, hired_on) values ('가상교육', '2026-01-02') returning id`);
  await db.query(`insert into public.training_targets (id, work_kind) values ($1, '현장직')`, [rows[0].id]);
  await db.query(PLAN);
  await db.query('insert into public.training_years (year, no_accident) values (2099, true)');
  await db.query(`update public.training_courses set plan_month = 5 where code = 'privacy'`);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    for (const table of TABLES) expect((await db.query(`select 1 from public.${table}`)).rowCount).toBe(0);
    expect((await db.query(`update public.training_courses set is_active = false`)).rowCount).toBe(0);
    await rejects(`insert into public.training_plans (course_id, slot) values (gen_random_uuid(), '2027-01')`, [], /row-level security/);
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

it('직원을 저장할 때 적은 근무 구분이 교육 대상에 들어가고, 다른 설정은 그대로 둔다', async () => {
  await actAs(users.admin);
  const save = async (item: object) => (await db.query('select public.save_employees($1) as id', [JSON.stringify([{ name: '가상구분', hired_on: '2026-01-02', ...item }])])).rows[0].id;
  const read = async (id: string) => (await db.query('select work_kind, privacy, pension from public.training_targets where id = $1', [id])).rows[0];
  const id = await save({});
  expect(await read(id)).toBeUndefined();
  await save({ id, work_kind: '현장직' });
  expect(await read(id)).toEqual({ work_kind: '현장직', privacy: true, pension: true });
  await db.query('update public.training_targets set privacy = false where id = $1', [id]);
  await save({ id, work_kind: '사무직' });
  await save({ id });
  expect(await read(id)).toEqual({ work_kind: '사무직', privacy: false, pension: true });
});

it('같은 자리의 일정은 한 줄로 바뀐다', async () => {
  await actAs(users.admin);
  await db.query(PLAN);
  await db.query(PLAN.replace('240', '180'));
  expect((await db.query(`select p.field_minutes from public.training_plans p join public.training_courses c on c.id = p.course_id where c.code = 'safety' and slot = '2027-01'`)).rows).toEqual([{ field_minutes: 180 }]);
  await rejects(PLAN.replace("'2027-01'", "'1월'"), [], /slot_check/);
});
