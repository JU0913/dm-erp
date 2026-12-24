import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const count = async (sql: string) => (await db.query(sql)).rowCount;

it('교육 파일은 관리자만 다루고, 자료는 교육 종류에 증빙은 한 번의 교육에 붙는다', async () => {
  await actAs(users.admin);
  const course = (await db.query(`select id from public.training_courses where code = 'disability'`)).rows[0].id;
  const session = (await db.query(`insert into public.training_sessions (course_id, status, held_on, minutes, method, attendees) values ($1, 'done', '2030-01-02', 0, '자료 배포', '[{"id":"x","name":"가상","minutes":0}]') returning id`, [course])).rows[0].id;
  const file = (await db.query(`insert into public.files (storage_bucket, storage_path, mime, size, sha256) values ('training', 'x/${session}.jpg', 'image/jpeg', 1, repeat('a', 64)) returning id`)).rows[0].id;
  const add = 'insert into public.training_files (course_id, session_id, kind, file_id, name) values ($1, $2, $3, $4, $5)';
  await rejects(add, [course, session, '교육자료', file, 'a.jpg'], /place_check/);
  await rejects(add, [course, null, '사진', file, 'a.jpg'], /place_check/);
  await db.query(add, [course, session, '사진', file, 'a.jpg']);
  await rejects(`update public.training_files set name = 'b.jpg'`, [], /permission denied/);
  await rejects('delete from public.training_files', [], /permission denied/);
  expect(await count(`select 1 from public.training_files where name = 'a.jpg'`)).toBeGreaterThan(0);
  expect(await count(`select 1 from public.audit_logs where table_name = 'training_files'`)).toBeGreaterThan(0);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect(await count('select 1 from public.training_files')).toBe(0);
    expect(await count('select 1 from public.app_settings')).toBe(0);
    await rejects(add, [course, session, '사진', file, 'c.jpg'], /row-level security/);
    await rejects(`insert into storage.objects (bucket_id, name) values ('training', 'x/y.jpg')`, [], /row-level security/);
  }
});
it('필요한 자격인력 수는 관리자만 바꾸고, 새 설정은 만들 수 없다', async () => {
  await actAs(users.admin);
  expect(await count(`update public.app_settings set value = 3 where key = 'repair_staff'`)).toBe(1);
  await rejects(`insert into public.app_settings (key, value) values ('repair_staff', 1)`, [], /permission denied/);
  await rejects(`update public.app_settings set value = -1`, [], /value_check/);
  await actAs(users.manager);
  expect(await count(`update public.app_settings set value = 9`)).toBe(0);
});
it('MSDS 목록이 들어 있고 관리자만 본다', async () => {
  await actAs(users.admin);
  expect(await count(`select 1 from public.work_records where menu = 'msds' and deleted_at is null and data ? 'hazard'`)).toBeGreaterThanOrEqual(72);
  await actAs(users.staff);
  expect(await count(`select 1 from public.work_records where menu = 'msds'`)).toBe(0);
});
