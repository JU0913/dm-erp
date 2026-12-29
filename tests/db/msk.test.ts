import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const count = async (sql: string) => (await db.query(sql)).rowCount;

it('마지막 조사와 3년 뒤 정기조사가 들어 있다', async () => {
  await actAs(users.admin);
  const { rows } = await db.query(`select status, due_on::text, done_on::text from public.work_records where menu = 'musculoskeletal' and created_by is null order by due_on`);
  expect(rows).toMatchObject([{ status: '완료', done_on: '2024-05-24' }, { due_on: '2027-05-24', done_on: null }]);
});
it('조사는 관리자만, 증상 답은 건강정보를 지정받은 관리자만 보고 변경 기록에서도 숨긴다', async () => {
  await actAs(users.admin);
  const record = (await db.query(`insert into public.work_records (menu, title, due_on) values ('musculoskeletal', '가상 조사', '2031-01-01') returning id`)).rows[0].id;
  const survey = (await db.query(`insert into public.msk_surveys (record_id, content) values ($1, '{}') returning id`, [record])).rows[0].id;
  const add = `insert into public.msk_answers (survey_id, person, dept, answers) values ($1, 'x', '가상부', '{"age": 77}')`;
  await db.query(`update public.sensitive_grants set deleted_at = now() where area = 'health_check' and deleted_at is null`);
  await rejects(add, [survey], /row-level security/);
  await db.query(`insert into public.sensitive_grants (user_id, area) values ($1, 'health_check')`, [users.admin]);
  await db.query(add, [survey]);
  expect(await count(`select 1 from public.audit_logs where table_name = 'msk_answers'`)).toBeGreaterThan(0);
  await db.query(`update public.sensitive_grants set deleted_at = now() where area = 'health_check' and deleted_at is null`);
  expect(await count('select 1 from public.msk_answers')).toBe(0);
  expect(await count(`select 1 from public.audit_logs where table_name = 'msk_answers'`)).toBe(0);
  await rejects('delete from public.msk_surveys', [], /permission denied/);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    for (const table of ['msk_surveys', 'msk_answers', 'msk_files', 'drive_links']) expect(await count(`select 1 from public.${table}`)).toBe(0);
    await rejects(`insert into storage.objects (bucket_id, name) values ('msk', 'x/y.jpg')`, [], /row-level security/);
    await rejects(`insert into public.drive_links (spot, name, url) values ('other', 'x', 'https://drive.google.com/x')`, [], /row-level security/);
  }
});
it('드라이브가 아닌 주소는 저장되지 않는다', async () => {
  await actAs(users.admin);
  for (const url of ['https://evil.example/drive.google.com/x', 'javascript:alert(1)', 'https://drive.google.com.evil.example/x']) await rejects(`insert into public.drive_links (spot, name, url) values ('other', 'x', $1)`, [url], /url_check/);
  expect(await count(`insert into public.drive_links (spot, name, url) values ('other', 'x', 'https://drive.google.com/file/d/zz-test/view')`)).toBe(1);
});
it('C드라이브 위치만 있어도 되지만, 둘 다 없거나 이상한 위치는 막는다', async () => {
  await actAs(users.admin);
  const add = `insert into public.drive_links (spot, name, path) values ('other', 'x', $1)`;
  for (const path of ['\\\\server\\a.xlsx', 'C:\\a\\..\\b.xlsx', 'C:\\a"b.xlsx', '/etc/passwd']) await rejects(add, [path], /path_check/);
  await rejects(add, [null], /drive_links_place/);
  await db.query(add, ['C:\\가상 폴더\\1.가상(시험), 표.xlsx']);
  await rejects(add, ['C:\\가상 폴더\\1.가상(시험), 표.XLSX'], /drive_links_path_key/);
});
