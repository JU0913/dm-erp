import { describe, expect, it } from 'vitest';
import { allMenuItems } from '@/config/menu';
import { GOAL_METRICS, POLICY_SIGNED, SAFETY_MAP } from '@/config/safety';
import { flowOf, goalState, orgChart, policyChanges, readGoals, readings, readOrg, readPolicy, riskSteps, stepState, suggestGoals } from '@/lib/safety';
import { DEFAULT_ORDER } from '@/lib/staff';
import type { Person } from '@/lib/training';
import type { WorkRecord } from '@/lib/work';

const TODAY = '2030-05-15';
const rec = (r: Partial<WorkRecord>): WorkRecord => ({
  id: r.title ?? 'x', menu: 'tbm', title: '가상', status: '예정', risk: '보통', due_on: TODAY, owner_id: null, equipment_id: null, source_id: null, data: {}, note: '', paper: '필요 없음', paper_place: '',
  done_on: null, evidence: null, evidence_note: '', created_at: '2030-05-01T00:00:00Z', updated_at: '2030-05-01T00:00:00Z', ...r,
});
const done = (r: Partial<WorkRecord>) => rec({ status: '완료', done_on: r.due_on ?? TODAY, evidence: '직접 확인', ...r });
const input = (records: WorkRecord[]) => ({ records, year: 2030, today: TODAY, accidents: 0, training: { done: 3, total: 4 }, health: true, checks: [] });

it('체계도의 12개 업무가 모두 있는 화면으로 이어진다', () => {
  const hrefs = new Set([...allMenuItems.map((m) => m.href), '/postings/contacts']);
  expect(SAFETY_MAP.flatMap((g) => g.items)).toHaveLength(12);
  for (const link of SAFETY_MAP.flatMap((g) => g.items).flatMap((i) => i.links)) expect([...hrefs], link.href).toContain(link.href.split(/[?#]/)[0]);
  for (const m of GOAL_METRICS) expect([...hrefs]).toContain(m.href);
});
describe('경영방침', () => {
  it('바뀐 곳만 고른다', () => {
    const next = { ...POLICY_SIGNED, items: POLICY_SIGNED.items.map((x, i) => (i === 1 ? { ...x, body: '새 글' } : x)) };
    expect(policyChanges(POLICY_SIGNED, next).map((c) => c.index)).toEqual([1]);
    expect(policyChanges(POLICY_SIGNED, POLICY_SIGNED)).toEqual([]);
    expect(policyChanges(POLICY_SIGNED, { ...POLICY_SIGNED, items: POLICY_SIGNED.items.slice(0, 7) })).toEqual([expect.objectContaining({ index: 7, after: '' })]);
  });
  it('제목이 없는 방침도 글자 하나 잃지 않고 저장한다', () => { expect(readPolicy(POLICY_SIGNED)).toEqual(POLICY_SIGNED); expect(POLICY_SIGNED.items).toHaveLength(8); });
  it('모양이 다른 값은 받지 않는다', () => { expect([readPolicy(null), readPolicy({ items: 'x' }), readPolicy({ items: [{ title: '', body: '' }] })]).toEqual([null, null, null]); });
});
describe('목표', () => {
  it('오늘까지 했어야 하는 일만 센다', () => {
    const v = readings(input([done({ due_on: '2030-05-13' }), rec({ due_on: '2030-05-14' }), rec({ due_on: '2030-05-20' }), done({ due_on: '2029-05-13' })]));
    expect(v.tbm).toEqual({ value: 50, note: '1 / 2일' });
    expect(v.training.value).toBe(75);
    expect(v.patrol.value).toBeNull();
  });
  it('넘지 말아야 할 목표와 채워야 할 목표를 다르게 본다', () => {
    const goal = (key: string, target: number) => readGoals({ items: [{ key, target }] })[0];
    expect(goalState(goal('accident', 0), { value: 0, note: '' }, true).label).toBe('달성');
    expect(goalState(goal('accident', 0), { value: 1, note: '' }, true).label).toBe('넘음');
    expect(goalState(goal('opinions', 4), { value: 1, note: '' }, true)).toMatchObject({ percent: 25, label: '진행 중' });
    expect(goalState(goal('tbm', 100), { value: null, note: '' }, true).label).toBe('자료 없음');
    expect(goalState(goal('tbm', 100), { value: 100, note: '' }, false).label).toBe('시작 전');
  });
  it('모르는 목표와 겹친 목표를 버리고 숫자를 범위 안에 둔다', () => {
    const list = readGoals({ items: [{ key: 'tbm', target: 900 }, { key: 'tbm', target: 1 }, { key: 'x' }, { key: 'own-a1', title: '직접', text: '내용' }, { key: 'own-a2' }] });
    expect(list.map((g) => [g.key, g.target])).toEqual([['tbm', 100], ['own-a1', 0]]);
  });
  it('자료가 없는 목표는 미리 고르지 않는다', () => {
    const picked = suggestGoals(readings(input([done({ due_on: '2030-05-13' })]))).filter((s) => s.picked).map((s) => s.key);
    expect(picked).toEqual(['accident', 'training', 'tbm']);
  });
});
it('조직도는 지금 다니는 사람만 넣고, 관리감독자를 정하지 않았으면 교육 설정에서 가져온다', () => {
  const id = (n: number) => `00000000-0000-0000-0000-00000000000${n}`;
  const p = (n: number, department: string, position: string, more: Partial<Person> = {}): Person => ({ id: id(n), name: `가상${n}`, department, position, hired_on: '2020-01-01', left_on: null, target: null, ...more });
  const boss = { work_kind: '현장직' as const, supervisor_on: '2020-02-01', env_on: null, privacy: true, pension: true, exempt: false };
  const people = [p(1, '', '대표이사'), p(2, '판금부', '부장', { target: boss }), p(3, '판금부', '사원'), p(4, '회계팀', '과장'), p(5, '도장부', '과장'), p(6, '도장부', '사원', { left_on: '2025-01-01' })];
  const chart = orgChart(readOrg({ officer: id(4), supervisors: [{ department: '도장부', id: id(5), duty: '환기' }] }), people, DEFAULT_ORDER, TODAY);
  expect([chart.ceo?.id, chart.officer?.id]).toEqual([id(1), id(4)]);
  expect(chart.teams.map((t) => [t.department, t.head?.id, t.members.map((m) => m.id)])).toEqual([['회계팀', undefined, []], ['판금부', id(2), [id(3)]], ['도장부', id(5), []]]);
});
it('위험성평가는 다섯 단계이고 적은 기록에 따라 나아간다', () => {
  expect(riskSteps([], 2030).map(stepState)).toEqual(['todo', 'todo', 'todo', 'todo', 'todo']);
  const hazard = rec({ id: 'h', menu: 'risk-assessments', data: { hazard: '화재', level: '높음', allow: '줄여야 함' } });
  const all = [hazard, done({ menu: 'risk-meetings' }), done({ menu: 'risk-actions', source_id: 'h', data: { after: '낮음' } }), done({ menu: 'risk-share', title: '평가 결과', data: { attendees: '가상' }, evidence: '첨부 파일' })];
  expect(riskSteps(all, 2030).map(stepState)).toEqual(['todo', 'now', 'done', 'done', 'done']);
});
it('올해 찾아 내년까지 고칠 위험은 두 해 모두에 나온다', () => {
  const hazard = rec({ menu: 'risk-assessments', due_on: '2031-01-20', data: { hazard: '화재' } });
  expect([2029, 2030, 2031, 2032].map((y) => flowOf([hazard], y)[1].value)).toEqual([0, 1, 1, 0]);
  expect(stepState(riskSteps([hazard], 2030)[1])).toBe('now');
});
