import { describe, expect, it } from 'vitest';
import { balanceOn, planMonths, type Entry, type Grant } from '@/lib/leave';
import { agreementInput, confirmInput, parseLeaveForm, type LeaveFormData } from '@/lib/leave-forms';

const holidays = new Set(['2027-01-01']);
const grant: Grant = { regular: 15, monthly: 0, carried: 0, adjustment: 0, note: '', prior_used: null };
const person = (id: string, extra = {}) => ({ id, name: `가상${id}`, position: '사원', department: '판금부', hired_on: '2020-01-01', left_on: null, leave_exempt: null, ...extra });
const people = [person('a'), person('b'), person('z', { position: '대표이사' })];
const entries = planMonths(2027, [1, 2, 3, 4], people, holidays, []);
const data = (extra: Partial<LeaveFormData> = {}): LeaveFormData => ({ people, entries, holidays, grants: new Map(people.map((p) => [p.id, grant])), earlyLeave: 0.25, today: '2027-02-01', ...extra });

it('주소의 값으로 양식을 고른다', () => {
  expect(parseLeaveForm('2027')).toMatchObject({ month: null, template: 'leave_agreement' });
  expect(parseLeaveForm('2027-04')).toMatchObject({ month: 4, template: 'leave_monthly_confirm' });
  for (const bad of ['2026', '2027-13', '2027-1', 'x']) expect(parseLeaveForm(bad)).toBeUndefined();
});

it('합의서 계획표는 전원과 나누는 날을 구분하고 대표를 뺀다', () => {
  const { input, warnings } = agreementInput(2027, data());
  const plan = input.plan as Record<string, string>[];
  expect(plan).toHaveLength(4);
  expect(plan[0]).toEqual({ month: '1월', everyone: '8·15·22일(금)', split: '25일(월): 가상a\n26일(화): 가상b', count: '4회' });
  expect(plan[3].count).toBe('5회');
  expect((input.signers as { name: string }[]).map((s) => s.name)).toEqual(['가상a', '가상b']);
  expect(warnings.join()).toContain('5회(10시간)');
});

describe('월별 확인서', () => {
  it('날짜, 차감, 월말 남은 연차를 채운다', () => {
    const rows = confirmInput(2027, 1, data({ entries: [...entries, { employee_id: 'a', work_date: '2027-01-12', code: '연' }] })).input.people as Record<string, string>[];
    expect(rows).toEqual([
      { name: '가상a', early: '8·15·22·25일', times: '4', off: '연차 12일', used: '2', left: '13' },
      { name: '가상b', early: '8·15·22·26일', times: '4', off: null, used: '1', left: '14' },
    ]);
  });
  it('알 수 없는 남은 연차는 비우고 알려준다', () => {
    const { input, warnings } = confirmInput(2027, 1, data({ grants: new Map(), today: '2027-01-10' }));
    expect((input.people as Record<string, string>[])[0].left).toBeNull();
    expect(warnings).toHaveLength(2);
  });
  it('차감이 0이면 동의 문구 대신 빼지 않는다고 적는다', () => {
    expect(confirmInput(2027, 1, data({ earlyLeave: 0 })).input.statement).toContain('빼지 않습니다');
  });
});

it('끝난 월차는 남은 연차에서 빠지고, 더 쉰 일수는 음수로 나온다', () => {
  const e = person('n', { hired_on: '2026-03-16' });
  const g: Grant = { ...grant, regular: 12, monthly: 2, prior_used: 4, carried: 5 };
  const used = (n: number): Entry[] => Array.from({ length: n }, (_, i) => ({ employee_id: 'n', work_date: `2027-04-${String(i + 5).padStart(2, '0')}`, code: '연' as const }));
  expect(balanceOn(e, g, [], new Set(), 0.25, 2027, '2027-03-15')).toBe(19);
  expect(balanceOn(e, g, [], new Set(), 0.25, 2027, '2027-03-16')).toBe(12);
  expect(balanceOn(e, { ...g, regular: 1 }, used(3), new Set(), 0.25, 2027, '2027-04-30')).toBe(-2);
});
