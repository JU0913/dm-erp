import { expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();
it('통장사본은 은행 이름이 있어야 하고 관리자만 본다', async () => {
  await actAs(users.admin);
  const { rows } = await db.query<{ id: string }>(`insert into public.files (storage_bucket, storage_path, mime, size, sha256) values ('corp', 'bankbook/test.pdf', 'application/pdf', 1, repeat('a', 64)) returning id`);
  const add = (kind: string, bank: string) => [`insert into public.corp_papers (kind, bank, dated_on, file_id) values ($1, $2, '2030-01-02', $3)`, [kind, bank, rows[0].id]] as const;
  await db.query(...(add('bankbook', '가상은행') as unknown as [string, unknown[]]));
  await db.query(...(add('business', '') as unknown as [string, unknown[]]));
  await rejects(add('bankbook', '')[0], [...add('bankbook', '')[1]], /corp_papers_bankbook_bank/);
  await rejects(add('articles', '가상은행')[0], [...add('articles', '가상은행')[1]], /corp_papers_bankbook_bank/);
  for (const role of ['manager', 'staff'] as const) { await actAs(users[role]); expect((await db.query('select 1 from public.corp_papers')).rowCount).toBe(0); }
});
