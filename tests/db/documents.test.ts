import { beforeEach, describe, expect, it } from 'vitest';
import { checkTemplate } from '@/lib/doc-engine/render';
import { actAs, asSystem, db, rejects, setupRoles, users } from './helpers';

setupRoles();

const YEAR = 2097; // 실제로 쓰는 번호와 겹치지 않는 연도
const letter = { recipient: '가상 수신', subject: '가상 제목', body: '가상 본문' };

async function version(key: string): Promise<string> {
  const { rows } = await db.query(
    `select v.id from public.template_versions v join public.document_templates t on t.id = v.template_id where t.key = $1`, [key]);
  return rows[0].id;
}

async function draft(ids: Record<string, string>, key: string, input: object = letter, on = `${YEAR}-05-01`, revisionOf: string | null = null) {
  const { rows } = await db.query(
    `insert into public.documents (site_id, template_version_id, title, issued_on, input, revision_of_id)
     values ((select id from public.sites where deleted_at is null limit 1), $1, '가상', $2, $3, $4) returning id`,
    [ids[key], on, JSON.stringify(input), revisionOf]);
  return rows[0].id as string;
}
const issue = async (id: string) => (await db.query('select public.issue_document($1) as no', [id])).rows[0].no as string;
const get = async (id: string) => (await db.query('select * from public.documents where id = $1', [id])).rows[0];

let ids: Record<string, string>;
beforeEach(async () => {
  ids = { letter: await version('official_letter'), shares: await version('shareholder_register') };
  await actAs(users.admin);
  await db.query(
    `insert into public.company_profiles (effective_from, legal_name, ceo_name, hq_address, phone)
     values ('${YEAR}-01-01', '가상 옛상호', '가상 대표', '가상 주소', '000'), ('${YEAR}-06-01', '가상 새상호', '가상 대표', '가상 주소', '000')`);
});

describe('등록된 양식', () => {
  it('모든 양식의 자리표시자가 올바르다', async () => {
    const { rows } = await db.query('select t.key, v.body_html, v.fields_schema, v.title_field from public.template_versions v join public.document_templates t on t.id = v.template_id');
    expect(rows.length).toBeGreaterThanOrEqual(7);
    for (const row of rows) {
      expect(checkTemplate(row.body_html, row.fields_schema), row.key).toEqual([]);
      expect(row.fields_schema.map((f: { key: string }) => f.key)).toContain(row.title_field);
    }
  });
});

it('지금 쓰는 양식은 회사 이름을 줄여 쓰고 사업장 이름을 넣지 않는다', async () => {
  const { rows } = await db.query('select distinct on (template_id) body_html from public.template_versions order by template_id, version desc');
  for (const { body_html } of rows) {
    expect(body_html).not.toMatch(/\{\{company\.legal_name\}\}|site\.name/);
    expect(body_html).toContain('{{company.legal_name | corp}}');
  }
});

describe('발행', () => {
  it('발행일에 유효한 상호가 들어가고, 이후 상호를 바꿔도 그대로다', async () => {
    const before = await draft(ids, 'letter', letter, `${YEAR}-05-31`);
    const after = await draft(ids, 'letter', letter, `${YEAR}-06-01`);
    await issue(before);
    await issue(after);
    expect((await get(before)).snapshot.company.legal_name).toBe('가상 옛상호');
    expect((await get(after)).snapshot.company.legal_name).toBe('가상 새상호');
    await db.query(`insert into public.company_profiles (effective_from, legal_name) values ('${YEAR}-01-01', '가상 바뀐상호')`);
    expect((await get(before)).snapshot.company.legal_name).toBe('가상 옛상호');
  });
  it('번호는 양식·연도별로 차례대로 붙는다', async () => {
    expect(await issue(await draft(ids, 'letter'))).toBe(`공문-${YEAR}-0001`);
    expect(await issue(await draft(ids, 'letter'))).toBe(`공문-${YEAR}-0002`);
    expect(await issue(await draft(ids, 'letter', letter, '2098-01-01'))).toBe('공문-2098-0001');
  });
  it('필수 입력이나 회사 정보가 비면 발행되지 않고, 번호도 건너뛰지 않는다', async () => {
    const noBody = await draft(ids, 'letter', { ...letter, body: '' });
    await rejects('select public.issue_document($1)', [noBody], /missing_input/);
    const noRows = await draft(ids, 'shares', { as_of: `${YEAR}-01-01`, par_value: 5000, holders: [] });
    await rejects('select public.issue_document($1)', [noRows], /missing_company|missing_input/);
    await db.query(`insert into public.company_profiles (effective_from, legal_name) values ('${YEAR}-03-01', '가상 빈정보')`);
    const noCompany = await draft(ids, 'letter', letter, `${YEAR}-03-01`);
    await rejects('select public.issue_document($1)', [noCompany], /missing_company/);
    expect(await issue(await draft(ids, 'letter', letter, `${YEAR}-02-01`))).toBe(`공문-${YEAR}-0001`);
  });
  it('발행한 문서는 고치거나 지울 수 없다', async () => {
    const id = await draft(ids, 'letter');
    await issue(id);
    await rejects(`update public.documents set input = '{}' where id = $1`, [id], /document_locked/);
    await rejects('update public.documents set deleted_at = now() where id = $1', [id], /document_locked/);
    await rejects(`update public.documents set snapshot = '{}' where id = $1`, [id], /permission denied/);
    await rejects(`update public.documents set status = 'draft' where id = $1`, [id], /permission denied/);
    await rejects('select public.issue_document($1)', [id], /not_draft/);
    await asSystem();
    await rejects(`update public.documents set snapshot = '{}' where id = $1`, [id], /document_locked/);
    await rejects(`update public.template_versions set body_html = ''`, [], /immutable/);
  });
});

describe('개정과 폐기', () => {
  it('개정본을 발행하면 원본은 개정됨이 되고 번호에 R이 붙는다', async () => {
    const first = await draft(ids, 'letter');
    await issue(first);
    const second = await draft(ids, 'letter', letter, `${YEAR}-05-02`, first);
    expect(await issue(second)).toBe(`공문-${YEAR}-0001-R1`);
    expect((await get(first)).status).toBe('superseded');
    expect(await issue(await draft(ids, 'letter', letter, `${YEAR}-05-03`, second))).toBe(`공문-${YEAR}-0001-R2`);
    await rejects('select public.issue_document($1)', [await draft(ids, 'letter', letter, `${YEAR}-05-03`, first)], /parent_not_issued/);
  });
  it('폐기에는 사유가 필요하고 기록은 남는다', async () => {
    const id = await draft(ids, 'letter');
    await issue(id);
    await rejects(`select public.void_document($1, ' ')`, [id], /reason_required/);
    await db.query(`select public.void_document($1, '가상 사유')`, [id]);
    expect(await get(id)).toMatchObject({ status: 'void', void_reason: '가상 사유', doc_no: `공문-${YEAR}-0001` });
  });
});

describe('문서 권한', () => {
  it('직원은 초안만 만들고, 발행·폐기는 할 수 없다', async () => {
    await actAs(users.staff);
    const id = await draft(ids, 'letter');
    await rejects('select public.issue_document($1)', [id], /forbidden/);
    await rejects(`select public.void_document($1, '가상')`, [id], /forbidden/);
    await actAs(users.manager);
    expect(await get(id)).toBeUndefined();
    expect((await db.query(`update public.documents set title = '가상2' where id = $1`, [id])).rowCount).toBe(0);
    await actAs(users.admin);
    expect(await get(id)).toBeDefined();
  });
  it.each(['manager', 'staff'] as const)('%s는 주주명부·위임장·사용인감계를 보거나 만들 수 없다', async (role) => {
    const secret = await draft(ids, 'shares');
    await actAs(users[role]);
    const { rows } = await db.query(`select key from public.document_templates where key in ('shareholder_register', 'power_of_attorney', 'seal_registration')`);
    expect(rows).toEqual([]);
    expect(await get(secret)).toBeUndefined();
    await rejects(
      `insert into public.documents (site_id, template_version_id, title, issued_on) values ((select id from public.sites limit 1), $1, '가상', '2097-01-01')`,
      [ids.shares], /row-level security/);
  });
  it('PDF는 문서를 볼 수 있는 사람에게만 보인다', async () => {
    const id = await draft(ids, 'letter');
    await db.query(`insert into storage.objects (bucket_id, name) values ('documents', $1)`, [`${id}/t.pdf`]);
    const count = async () => (await db.query('select 1 from storage.objects where name = $1', [`${id}/t.pdf`])).rowCount;
    expect(await count()).toBe(1);
    await actAs(users.staff);
    expect(await count()).toBe(0);
  });
});

it('1차 촉구서의 회신서는 받은 날과 회신 기한을 발행일로 채운다', async () => {
  const { rows } = await db.query(`select v.body_html from public.template_versions v join public.document_templates t on t.id = v.template_id where t.key in ('leave_annual_1', 'leave_monthly_1') and v.version = 2`);
  expect(rows).toHaveLength(2);
  for (const { body_html } of rows) expect(body_html).toContain('{{doc.issued_on | date}}</td><th>회신 기한(10일)</th><td>{{doc.issued_on | after10days}}까지');
});
