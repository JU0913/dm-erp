import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
const URL = `https://script.google.com/macros/s/${'x'.repeat(40)}/exec`;
const INSERT = 'insert into public.calendar_links (url) values ($1)';

it('구글 캘린더 주소는 관리자만 보고 쓰며, 하나만 연결한다', async () => {
  await actAs(users.admin);
  await db.query('update public.calendar_links set deleted_at = now() where deleted_at is null');
  await db.query(INSERT, [URL]);
  await rejects(INSERT, [URL.replace('x', 'y')], /calendar_links_one/);
  await rejects(`update public.calendar_links set url = $1`, [URL], /permission denied/);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.calendar_links')).rowCount).toBe(0);
    expect((await db.query('update public.calendar_links set sent_at = now()')).rowCount).toBe(0);
    expect((await db.query(`select 1 from public.audit_logs where table_name = 'calendar_links'`)).rowCount).toBe(0);
    await rejects(INSERT, [URL], /row-level security/);
  }
});
it('구글 Apps Script가 아닌 주소는 저장되지 않는다', async () => {
  await actAs(users.admin);
  await db.query('update public.calendar_links set deleted_at = now() where deleted_at is null');
  await rejects(INSERT, ['https://example.test/macros/s/xxxxxxxxxxxxxxxxxxxxxxxx/exec'], /check/);
});
it('가져온 일정은 연결한 본인만 보고, 변경 기록에 남지 않는다', async () => {
  await actAs(users.admin);
  await db.query('update public.calendar_links set deleted_at = now() where deleted_at is null');
  const { rows } = await db.query(`${INSERT} returning id`, [URL]);
  await db.query(`insert into public.calendar_sync (link_id, version, events) values ($1, 2, '[{"title": "가상 개인 일정"}]')`, [rows[0].id]);
  expect((await db.query('select 1 from public.calendar_sync where link_id = $1', [rows[0].id])).rowCount).toBe(1);
  expect((await db.query(`select 1 from public.audit_logs where before::text like '%가상 개인 일정%' or after::text like '%가상 개인 일정%'`)).rowCount).toBe(0);
  await rejects(`update public.calendar_sync set created_by = $1`, [users.staff], /permission denied/);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.calendar_sync')).rowCount).toBe(0);
    await rejects('insert into public.calendar_sync (link_id) values ($1)', [rows[0].id], /row-level security/);
  }
});
