import { describe, expect, it } from 'vitest';
import { hasResidentNo, readInput } from '@/lib/doc-engine/input';
import { checkTemplate, findMissing, renderBody } from '@/lib/doc-engine/render';
import type { DocContext, DocField } from '@/lib/doc-engine/types';

const fields: DocField[] = [
  { key: 'name', label: '성명', type: 'text', required: true, max: 10 },
  { key: 'from', label: '시작', type: 'date' },
  { key: 'to', label: '끝', type: 'date', after: 'from' },
  { key: 'holders', label: '주주', type: 'rows', sum: 'shares', columns: [
    { key: 'name', label: '성명', type: 'text', required: true }, { key: 'kind', label: '종류', type: 'text', default: '보통주' }, { key: 'shares', label: '주식 수', type: 'number', required: true },
  ] },
];
const context = (input: DocContext['input']): DocContext => ({ company: { legal_name: '가상 & 상사', ceo_name: '' }, site: {}, input, issued_on: '2026-02-05', doc_no: null });
const render = (template: string, input: DocContext['input'] = { name: '가상' }) => renderBody(template, fields, ['ceo_name'], context(input));

it('발행일부터 10일 뒤를 계산한다', () => {
  const render = (issued_on: string) => renderBody('{{doc.issued_on | after10days}}', [], [], { company: {}, site: {}, input: {}, issued_on, doc_no: null });
  expect([render('2026-12-22'), render('2027-07-01'), render('')]).toEqual(['2027년 1월 1일', '2027년 7월 11일', '']);
});

describe('양식 렌더러', () => {
  it('값을 이스케이프하고 날짜를 한글로 쓴다', () => {
    expect(render('{{company.legal_name}} {{input.name}}', { name: '<img onerror=x>' })).toBe('가상 &#38; 상사 &#60;img onerror=x&#62;');
    expect(render('{{doc.issued_on | date}}')).toBe('2026년 2월 5일');
  });
  it('입력한 글자 안의 자리표시자는 다시 해석하지 않는다', () => {
    for (const [full, short] of [['주식회사 가상상사', '(주)가상상사'], ['가상상사 주식회사', '가상상사(주)'], ['(주)가상상사', '(주)가상상사']]) expect(render('{{input.name | corp}}', { name: full })).toBe(short);
    expect(render('{{input.name}}', { name: '{{company.legal_name}}' })).toBe('{{company.legal_name}}');
  });
  it('빈 필수 값은 표시하고, 빈 선택 값과 조건 구간은 비운다', () => {
    expect(render('{{company.ceo_name}}|{{input.name}}|{{input.from}}|{{#if input.from}}보임{{/if}}', {})).toBe('<mark>[확인 필요]</mark>|<mark>[확인 필요]</mark>||');
    expect(findMissing(fields, ['ceo_name'], context({})).map((m) => m.key)).toEqual(['ceo_name', 'name']);
  });
  it('행을 반복하고 합계와 지분율을 계산한다', () => {
    const holders = [{ name: '가', shares: 2000 }, { name: '나', shares: 1000 }];
    expect(render('{{#each input.holders}}{{row.index}}{{row.name}}{{row.percent}} {{/each}}{{input.holders_sum | number}}', { holders })).toBe('1가66.67% 2나33.33% 3,000');
  });
  it('잘못된 양식을 알아낸다', () => {
    expect(checkTemplate('{{input.nope}}{{company.legal_name | shout}}{{row.name}}', fields)).toHaveLength(3);
    expect(() => render('{{#if input.name}}')).toThrow(/닫히지/);
  });
});

describe('입력 읽기', () => {
  it('주민등록번호를 거르고 법인등록번호와 전화번호는 통과시킨다', () => {
    for (const value of ['900101-1234567', '번호 9001011234567 입니다', '010203 - 3000000']) expect(hasResidentNo(value)).toBe(true);
    for (const value of ['110111-1234567', '010-1234-5678', '123-45-67890', '900101']) expect(hasResidentNo(value)).toBe(false);
    expect(readInput([{ key: 'name', label: '성명', type: 'text' }], { name: '900101-1234567' }).error).toMatch(/주민등록번호/);
  });
  it('양식에 없는 항목은 버리고, 날짜 순서와 길이를 확인한다', () => {
    expect(readInput(fields, { name: ' 가 ', hack: 1 }).input).toEqual({ name: '가', from: null, to: null, holders: [] });
    expect(readInput(fields, { from: '2026-02-01', to: '2026-01-01' }).error).toMatch(/빠를 수 없습니다/);
    expect(readInput(fields, { name: '가'.repeat(11) }).error).toMatch(/10자/);
  });
  it('비워 둔 줄은 버리고, 덜 채운 줄은 알려준다', () => {
    expect(readInput(fields, { holders: [{ kind: '보통주' }, { name: '가', shares: '1,000' }] }).input.holders).toEqual([{ name: '가', kind: null, shares: 1000 }]);
    expect(readInput(fields, { holders: [{ name: '가' }] }).error).toMatch(/1번: 주식 수/);
  });
});
