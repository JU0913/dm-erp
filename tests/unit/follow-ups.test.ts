import { describe, expect, it } from 'vitest';
import { REGISTERS, type RegisterKey } from '@/config/registers';
import { followUps, type FollowInput } from '@/lib/follow-ups';
import { buildEvents } from '@/lib/google-calendar';
import { leavingRoutines, leavingSteps } from '@/lib/leaving';
import { screenOf } from '@/lib/office';
import { guess, isQuick, openHref } from '@/lib/quick';
import { buildBoard } from '@/lib/tasks';
import type { WorkData, WorkRecord } from '@/lib/work';

const TODAY = '2026-12-30';
const record = (menu: RegisterKey, data: WorkData, extra: Partial<WorkRecord> = {}): WorkRecord => ({ id: 'r', menu, title: '가상 기록', status: '사용 중', risk: '보통', due_on: null, owner_id: null, equipment_id: null, source_id: null, data, note: '', done_on: null, created_at: '2026-12-28T01:00:00Z', ...extra } as WorkRecord);
const base: FollowInput = { records: [], accidents: [], profiles: [], people: [], papers: [], plan: null, today: TODAY, holidays: new Set(['2027-01-01']) };
/** 게시·비치 서류는 늘 나오므로 따로 본다. */
const run = (extra: Partial<FollowInput>) => followUps({ ...base, ...extra }).filter((r) => !r.key.startsWith('follow:postings:'));
const keys = (extra: Partial<FollowInput>) => run(extra).map((r) => [r.key, r.due]);

describe('등록하면 뒤따라 나오는 일', () => {
  it('임원 취임은 2주 안에 등기, 등기한 날을 적으면 사라진다', () => {
    const officer = record('officers', { position: '사내이사', appointed_on: '2026-12-28' });
    expect(run({ records: [officer] })).toMatchObject([{ key: 'follow:officer:r', due: '2027-01-11', recorded: true, legal: true, title: '임원 변경등기 · 사내이사' }]);
    expect(keys({ records: [{ ...officer, data: { ...officer.data, registered_on: '2026-12-30' } }] })).toEqual([]);
    expect(keys({ records: [record('officers', { position: '감사', appointed_on: '2025-03-01' }), record('officers', {})] })).toEqual([]);
  });
  it('환경기술인 임명 신고', () => {
    expect(keys({ records: [record('env-manager', { on: '2026-12-29' })] })).toEqual([['follow:env:r', '2027-01-03']]);
    expect(keys({ records: [record('env-manager', { on: '2026-12-29', reported_on: '2026-12-30' })] })).toEqual([]);
  });
  it('세금계산서를 아직 안 끊은 매출은 달마다 하나로 묶는다', () => {
    const sale = (id: string, data: WorkData) => record('sales', { type: '매출', invoice: '아직', on: '2026-12-10', ...data }, { id });
    const list = run({ records: [sale('a', {}), sale('b', { on: '2026-12-20' }), sale('c', { invoice: '해당 없음' }), sale('d', { type: '매입' })] });
    expect(list).toMatchObject([{ key: 'follow:invoice:2026-12', title: '12월 매출 세금계산서 발행 (2건)', due: '2027-01-10', by: '2027-01-08', from: '2026-12-10' }]);
  });
  it('회사 이름·주소가 바뀌면 등기와 사업자등록 정정, 처음 넣은 정보는 아니다', () => {
    const profile = { id: 'p1', effective_from: '2025-01-01', legal_name: '가상상사', hq_address: '가상시 1', ceo_name: '' };
    expect(keys({ profiles: [profile] })).toEqual([]);
    expect(keys({ profiles: [{ ...profile, id: 'p2', effective_from: '2027-01-04', legal_name: '가상모터스' }, profile] }).map(([k]) => k)).toEqual(['follow:corp-register:p2', 'follow:biz-register:p2', 'follow:notify:p2']);
    expect(keys({ profiles: [profile, { ...profile, id: 'p2', effective_from: '2026-12-20', ceo_name: '나가상' }] })).toEqual([]); // 빈칸을 채운 것
  });
  it('조치가 필요한 점검은 개선조치를 만들 때까지 나온다', () => {
    const patrol = record('patrol', { result: '조치 필요' }, { due_on: '2026-12-29', status: '완료', done_on: '2026-12-29' });
    expect(run({ records: [patrol] })).toMatchObject([{ key: 'follow:fix:r', href: '/work/risk-actions?new&from=r', legal: false }]);
    expect(keys({ records: [patrol, record('risk-actions', {}, { id: 'x', source_id: 'r' })] })).toEqual([]);
    expect(keys({ records: [record('opinions', { hazard: '없음' }), record('patrol', { result: '이상 없음' }, { id: 's' })] })).toEqual([]);
  });
  it('건강진단은 내용이 개선조치나 제목으로 새지 않는다', () => {
    const [fix] = run({ records: [record('health-checks', { result: '조치 필요', on: '2026-12-29' }, { title: '홍가상 검진', status: '진행 중' })] });
    expect(JSON.stringify(fix)).not.toMatch(/홍가상|risk-actions/);
  });
  it('검사를 마쳤는데 다음 예정이 없으면 알리고, 예정이 있으면 알리지 않는다', () => {
    const done = record('inspections', { check: 'lift', on: '2026-12-20' }, { status: '완료', done_on: '2026-12-20', title: '리프트' });
    expect(run({ records: [done] }).map((r) => r.key)).toEqual(['follow:next:r']);
    expect(keys({ records: [done, { ...done, id: 'n', status: '예정', done_on: null, due_on: '2027-12-20', data: { check: 'lift' } }] })).toEqual([]);
  });
  it('새 설비는 점검 일정을 잡으라고 한다', () => {
    const lift = record('equipment', { type: '리프트' }, { id: 'e' });
    expect(keys({ records: [lift] })).toEqual([['follow:equip:e', '2027-01-11']]);
    expect(keys({ records: [lift, record('inspections', {}, { equipment_id: 'e', status: '예정', due_on: '2027-02-01' })] })).toEqual([]);
    expect(keys({ records: [{ ...lift, created_at: '2026-11-01T00:00:00Z' }] })).toEqual([]);
  });
  it('위험성평가는 마지막 평가에서 1년', () => {
    expect(keys({ records: [record('risk-assessments', { on: '2026-02-10' })] })).toEqual([['follow:yearly-risk:2026-02', '2027-02-10']]);
    expect(keys({})).toEqual([]);
  });
  it('계약 끝남과 1부 주기는 볼 수 있는 사람에게만', () => {
    const people = [{ id: 'k', name: '가상직원', left_on: null }];
    const paper = { id: 'c', employee_id: 'k', kind: 'contract' as const, contract_type: null, start_on: '2026-12-28', signed_on: '2026-12-28', delivered_on: null, end_on: '2027-06-30' };
    expect(run({ people, papers: [paper] }).map((r) => r.key)).toEqual(['follow:contract-end:c', 'follow:deliver:c']);
    expect(run({ people: [{ ...people[0], left_on: '2027-01-31' }], papers: [paper] })).toEqual([]);
    expect(run({ people, papers: null })).toEqual([]);
  });
  it('게시 서류는 달마다 한 건이고, 구글로는 이름이 나가지 않는다', () => {
    const list = followUps(base).filter((r) => r.key.startsWith('follow:postings:'));
    expect(list).toMatchObject([{ key: 'follow:postings:2026-12', by: '2026-12-31' }]);
    const officer = followUps({ ...base, records: [record('sales', { type: '매출', invoice: '아직', on: '2026-12-10' }, { title: '홍가상' })] });
    const board = buildBoard([], [], TODAY, officer);
    expect(JSON.stringify(buildEvents(board, TODAY, []))).not.toContain('홍가상');
    expect(board.now.map((i) => screenOf(i)?.id)).toContain('sales');
  });
});

describe('입사 처리와 주차', () => {
  const id = '11111111-1111-4111-8111-111111111111';
  const none = { papers: [], tasks: [], records: [], holidays: new Set<string>() };
  const hired = { id, name: '가상직원', left_on: null, hired_on: '2026-12-28', position: '정비사' };
  it('입사하면 근로계약서와 취득신고, 옛 직원과 대표는 아니다', () => {
    expect(leavingSteps(hired, none).map((s) => [s.key, s.due])).toEqual([[`hire:contract:${id}`, '2026-12-28'], [`hire:join:${id}`, '2027-01-11']]);
    expect(leavingSteps({ ...hired, hired_on: '2026-03-01' }, none)).toEqual([]);
    expect(leavingSteps({ ...hired, position: '대표이사' }, none)).toEqual([]);
    const contract = { employee_id: id, kind: 'contract' as const, reason: null, signed_on: '2026-12-28', delivered_on: '2026-12-28' };
    const joined = record('insurance', { type: '취득', person: '가상직원' }, { status: '완료', done_on: '2026-12-30' });
    expect(leavingRoutines([hired], { ...none, papers: [contract], records: [joined] })).toEqual([]);
  });
  it('퇴사하면 직원 차의 주차 등록을 뺀다', () => {
    const car = record('vehicles', { type: '직원 차량', user: '가상직원' });
    const left = { ...hired, hired_on: '2020-01-01', left_on: '2026-12-31' };
    expect(leavingSteps(left, { ...none, records: [car] }).map((s) => s.step)).toContain('car');
    expect(leavingSteps(left, { ...none, records: [{ ...car, status: '종료' }] }).map((s) => s.step)).not.toContain('car');
  });
});

describe('빠른 등록이 들어갈 목록', () => {
  it.each([['리프트 정기점검 예약', 'inspections'], ['12월 원천세 납부', 'taxes'], ['필터 교체', 'filters'], ['4대보험 취득신고', 'insurance'], ['폐유 처리', 'waste'], ['블로그 글 올리기', 'channels'], ['소화기 점검', 'fire-electric'], ['리프트 고장 수리', 'maintenance'], ['특수건강진단 예약', 'health-checks']])('%s', (title, menu) => {
    expect(guess(title)?.menu).toBe(menu);
    expect(REGISTERS).toHaveProperty(menu);
  });
  it('모르는 말은 할 일로 둔다', () => { expect(guess('사무실 화분 물주기')).toBeUndefined(); });
  it('적을 것이 더 있는 목록은 이름과 날짜를 채운 등록 화면으로 간다', () => {
    expect(isQuick('taxes')).toBe(true);
    expect(isQuick('health-checks')).toBe(false);
    const url = new URL(openHref('inspections', '리프트 점검', '2027-01-10'), 'http://x');
    expect([url.pathname, url.searchParams.has('new'), url.searchParams.get('check'), url.searchParams.get('title'), url.searchParams.get('due')]).toEqual(['/work/inspections', true, 'lift', '리프트 점검', '2027-01-10']);
  });
});
