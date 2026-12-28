import { describe, expect, it } from 'vitest';
import { POSTING_ITEMS } from '@/config/postings';
import { REGISTERS } from '@/config/registers';
import { candidates, checkupRoutines, readRoster, rosterSummary } from '@/lib/checkup';
import { contactChanges, customPostings, postingRoutines, postingRows, readContacts, wageOf, wageYear } from '@/lib/postings';
import type { Person } from '@/lib/training';
import type { WorkData, WorkRecord } from '@/lib/work';

const NONE = new Set<string>();
const record = (menu: string, data: WorkData, extra: Partial<WorkRecord> = {}): WorkRecord => ({ id: 'r', menu: menu as WorkRecord['menu'], title: '가상 기록', status: '사용 중', risk: '보통', due_on: null, owner_id: null, equipment_id: null, source_id: null, data, note: '', paper: '필요 없음', paper_place: '', done_on: null, evidence: null, evidence_note: '', created_at: '2026-12-01T00:00:00Z', updated_at: '2026-12-01T00:00:00Z', ...extra });
const state = (all: WorkRecord[], key: string, today = '2026-12-28') => postingRows(all, today).find((r) => r.item.key === key)!;

describe('게시·비치 서류', () => {
  it('꼭 붙일 것은 기록이 없으면 알리고, 붙이면 바뀐다', () => {
    expect(state([], 'rules').state).toBe('missing');
    expect(state([], 'cctv').state).toBe('none');
    expect(state([], 'contacts').state).toBe('none');
    const rules = record('postings', { item: '취업규칙', place: '휴게실', on: '2026-12-01' });
    expect(state([rules], 'rules')).toMatchObject({ state: 'posted', note: expect.stringContaining('휴게실') });
    expect(state([{ ...rules, status: '종료' }], 'rules').state).toBe('missing');
    expect(state([{ ...rules, due_on: '2026-12-27' }], 'rules').state).toBe('due');
  });
  it('최저임금은 12월부터 다음 해 것을 붙여야 하고, 붙이면 할 일에서 빠진다', () => {
    expect([wageYear('2026-11-30'), wageYear('2026-12-01'), wageYear('2027-01-02')]).toEqual([2026, 2027, 2027]);
    const old = record('postings', { item: '최저임금 안내', year: '2026' });
    expect(state([old], 'wage').state).toBe('missing');
    expect(postingRoutines([old], '2026-12-28', NONE)).toMatchObject([{ key: 'posting:wage:2027', due: '2026-12-31', by: '2026-12-31' }]);
    expect(postingRoutines([record('postings', { item: '최저임금 안내', year: '2027' })], '2026-12-28', NONE)).toEqual([]);
    expect(wageOf(2027)).toEqual({ hourly: 10_700, daily: 85_600, monthly: 2_236_300 });
    expect(wageOf(2099)).toBeUndefined();
  });
  it('MSDS는 MSDS 메뉴의 표시를 따른다', () => {
    expect(state([], 'msds').state).toBe('missing');
    expect(state([record('msds', { posted: '게시함' }), record('msds', { posted: '아직' })], 'msds')).toMatchObject({ state: 'missing', note: '제품 2개 중 1개 남음' });
    expect(state([record('msds', { posted: '게시함' })], 'msds').state).toBe('posted');
  });
  it('회사가 따로 붙인 것을 나눠 보여준다', () => {
    expect(customPostings([record('postings', { item: null }), record('postings', { item: '취업규칙' }), record('notices', {})])).toHaveLength(1);
    expect(REGISTERS.postings.fields.find((f) => f.key === 'item')!.options).toEqual(POSTING_ITEMS.map((i) => i.label));
  });
  it('비상연락망은 이름 없는 줄을 빼고, 바뀐 직원을 알려준다', () => {
    const id = '00000000-0000-0000-0000-000000000001';
    const c = readContacts({ people: [{ id, name: ' 홍가상 ', phone: '010' }, { name: '' }, null], outside: 'x' });
    expect(c).toEqual({ people: [{ id, name: '홍가상', role: '', phone: '010' }], outside: [], note: '' });
    const changes = contactChanges(c.people, [{ id: '2', name: '김가상' }]);
    expect([changes.joined.map((p) => p.name), changes.left.map((p) => p.name)]).toEqual([['김가상'], ['홍가상']]);
  });
});

describe('건강진단 대상 직원', () => {
  const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
  const person = (n: number, work_kind: '현장직' | '사무직' | '대표', extra: Partial<Person> = {}): Person => ({ id: id(n), name: `가상${n}`, department: '', position: '', hired_on: '2020-01-01', left_on: null, target: { work_kind, supervisor_on: null, env_on: null, privacy: true, pension: true, exempt: false }, ...extra });
  const people = [person(1, '현장직'), person(2, '사무직'), person(3, '대표'), person(4, '현장직', { left_on: '2026-05-01' }), person(5, '현장직', { hired_on: '2026-10-12' })];
  const births = new Map([[id(1), '1981-01-01'], [id(2), '1990-01-01']]);
  const checkup = (roster: object[], extra: Partial<WorkRecord> = {}) => record('health-checks', { check: 'general', roster: JSON.stringify(roster) }, { id: 'old', status: '완료', due_on: '2025-12-31', ...extra });
  it('대표와 퇴사한 사람을 빼고 모두 고르고, 공단 차례와 올해 입사를 알려준다', () => {
    const list = candidates('general', people, births, [], '2026-12-28');
    expect(list.map((c) => [c.name, c.picked, c.tags])).toEqual([['가상1', true, []], ['가상2', true, ['올해 공단 검진 차례']], ['가상3', false, []], ['가상5', true, ['올해 입사']]]);
  });
  it('지난해 받은 사무직은 빼 두고, 현장직은 다시 고른다', () => {
    const past = checkup([{ id: id(1), name: '가상1', on: '2025-11-01' }, { id: id(2), name: '가상2', on: '2025-11-01' }]);
    const list = candidates('general', people, births, [past], '2026-12-28');
    expect(list.map((c) => c.picked)).toEqual([true, false, false, true]);
    expect(list[1].tags).toContain('지난해 받음');
  });
  it('저장한 명단을 그대로 이어서 보여주고, 특수검진은 지난번 사람을 고른다', () => {
    const mine = checkup([{ id: id(3), name: '가상3', on: '2026-12-01' }, { id: id(4), name: '가상4', on: null }], { id: 'now', due_on: '2026-12-31', status: '예정' });
    expect(candidates('general', people, births, [mine], '2026-12-28', mine).filter((c) => c.picked).map((c) => [c.name, c.on])).toEqual([['가상3', '2026-12-01'], ['가상4', null]]);
    const special = record('health-checks', { check: 'special', roster: JSON.stringify([{ id: id(1), name: '가상1', on: null }]) }, { id: 's' });
    expect(candidates('special', people, births, [special], '2026-12-28').filter((c) => c.picked).map((c) => c.name)).toEqual(['가상1']);
  });
  it('명단을 확인해서 읽고 남은 사람을 센다', () => {
    const roster = readRoster(JSON.stringify([{ id: id(1), name: 'ㄱ', on: '2026-13-01' }, { id: id(1), name: '중복' }, { id: 'x' }, null, { id: id(2), name: 'ㄴ', on: '2026-12-01' }]));
    expect(rosterSummary(roster)).toMatchObject({ total: 2, done: 1, left: ['ㄱ'], result: '일부 남음' });
    expect(readRoster('깨진 값')).toEqual([]);
  });
  it('올해 기록이 없으면 10월부터 할 일로 알린다', () => {
    expect(checkupRoutines([], '2026-09-30', NONE)).toEqual([]);
    expect(checkupRoutines([checkup([])], '2026-12-28', NONE)).toMatchObject([{ key: 'checkup:2026', due: '2026-12-31' }]);
    expect(checkupRoutines([checkup([], { due_on: '2026-12-31' })], '2026-12-28', NONE)).toEqual([]);
  });
});
