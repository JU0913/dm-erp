import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
it('회사 문서는 관리자만 보고 쌓으며, 저장한 내용은 고칠 수 없다', async () => {
  const add = (key: string, year = 'null') => `insert into public.office_docs (key, year, effective_on, body) values ('${key}', ${year}, '2030-01-02', '{"items": []}')`;
  await actAs(users.admin);
  await db.query(add('policy'));
  await db.query(add('policy'));
  await db.query(add('goals', '2030'));
  await rejects(add('goals'), [], /office_docs_goals_year/);
  await rejects(add('org', '2030'), [], /office_docs_goals_year/);
  await rejects(add('other'), [], /check/);
  await rejects(`update public.office_docs set body = '{}'`, [], /permission denied/);
  for (const role of ['manager', 'staff'] as const) {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.office_docs')).rowCount).toBe(0);
    await rejects(add('policy'), [], /row-level security/);
  }
});
