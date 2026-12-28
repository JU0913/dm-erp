import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
it('비상연락망은 관리자만 보고 고친다', async () => {
  const INSERT = `insert into public.posting_docs (key, body) values ('contacts', '{}')`;
  await actAs(users.admin);
  await db.query('update public.posting_docs set deleted_at = now() where deleted_at is null');
  await db.query(INSERT);
  await rejects(INSERT, [], /posting_docs_key/);
  await rejects(`insert into public.posting_docs (key, body) values ('other', '{}')`, [], /check/);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.posting_docs')).rowCount).toBe(0);
    expect((await db.query(`update public.posting_docs set body = '{}'`)).rowCount).toBe(0);
    await rejects(INSERT, [], /row-level security/);
  }
});
