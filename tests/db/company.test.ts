import { describe, expect, it } from 'vitest';
import { actAs, db, rejects, setupRoles, users } from './helpers';

setupRoles();

const addCompany = `insert into public.company_profiles (effective_from, legal_name) values ($1, $2) returning id`;
const addBank = `insert into public.bank_accounts (purpose, effective_from, bank_name, account_no, holder)
  values ($1, $2, '가상은행', '000-000-000000', '가상') returning id`;

describe('회사 정보 권한', () => {
  it.each(['manager', 'staff'] as const)('%s는 보기만 하고 등록·수정할 수 없다', async (role) => {
    await actAs(users[role]);
    expect((await db.query('select 1 from public.company_profiles')).rowCount).toBeGreaterThan(0);
    expect((await db.query('select 1 from public.sites')).rowCount).toBeGreaterThan(0);
    await rejects(addCompany, ['2099-01-01', '가상'], /row-level security/);
    await rejects(addBank, ['가상용도', '2099-01-01'], /row-level security/);
    await rejects(`insert into public.sites (name, status) values ('가상', '예정')`, [], /row-level security/);
    expect((await db.query(`update public.sites set name = '가상'`)).rowCount).toBe(0);
    expect((await db.query('update public.company_profiles set deleted_at = now()')).rowCount).toBe(0);
  });

  it('계좌는 직원에게 보이지 않는다', async () => {
    await actAs(users.admin);
    await db.query(addBank, ['가상용도', '2099-01-01']);
    const count = async () => (await db.query(`select 1 from public.bank_accounts where purpose = '가상용도'`)).rowCount;
    await actAs(users.manager);
    expect(await count()).toBe(1);
    await actAs(users.staff);
    expect(await count()).toBe(0);
  });

  it('로그인하지 않으면 읽을 수 없다', async () => {
    await db.query('set local role anon');
    for (const table of ['sites', 'files', 'company_profiles', 'brand_assets', 'bank_accounts']) {
      await rejects(`select 1 from public.${table}`, [], /permission denied/);
    }
  });
});

describe('시행일 이력', () => {
  it('admin도 등록한 내용을 덮어쓰거나 지울 수 없다', async () => {
    await actAs(users.admin);
    await rejects(`update public.company_profiles set legal_name = '가상'`, [], /permission denied/);
    await rejects(`update public.bank_accounts set account_no = '111-111'`, [], /permission denied/);
    await rejects('delete from public.company_profiles', [], /permission denied/);
  });

  it('같은 시행일로 등록하면 이전 행은 취소되고 기록은 남는다', async () => {
    await actAs(users.admin);
    const first = (await db.query(addCompany, ['2099-01-01', '가상 1'])).rows[0].id;
    await db.query(addCompany, ['2099-01-01', '가상 2']);
    const { rows } = await db.query(
      `select legal_name, deleted_at is null as active from public.company_profiles where effective_from = '2099-01-01' order by legal_name`);
    expect(rows).toEqual([{ legal_name: '가상 1', active: false }, { legal_name: '가상 2', active: true }]);
    const log = await db.query(`select action from public.audit_logs where row_id = $1 order by id`, [first]);
    expect(log.rows.map((r) => r.action)).toEqual(['insert', 'update']);
  });

  it('계좌는 용도가 다르면 같은 시행일이어도 함께 유효하다', async () => {
    await actAs(users.admin);
    await db.query(addBank, ['가상 A', '2099-01-01']);
    await db.query(addBank, ['가상 B', '2099-01-01']);
    const { rowCount } = await db.query(`select 1 from public.bank_accounts where effective_from = '2099-01-01' and deleted_at is null`);
    expect(rowCount).toBe(2);
  });
});

describe('직인 파일', () => {
  it('직인은 admin만, 로고는 전원이 볼 수 있다', async () => {
    await db.query(`insert into storage.objects (bucket_id, name) values ('brand', 'seal/t.png'), ('brand', 'logo/t.png')`);
    const names = async () => (await db.query(
      `select name from storage.objects where name in ('seal/t.png', 'logo/t.png') order by name`)).rows.map((r) => r.name);
    await actAs(users.admin);
    expect(await names()).toEqual(['logo/t.png', 'seal/t.png']);
    for (const role of ['manager', 'staff'] as const) {
      await actAs(users[role]);
      expect(await names()).toEqual(['logo/t.png']);
      await rejects(`insert into storage.objects (bucket_id, name) values ('brand', 'logo/x.png')`, [], /row-level security/);
    }
  });
});
