import { describe, expect, it } from 'vitest';
import {
  earlyLeaveDays, planMonth, planMonths, readGrant, readPeriod, suggestGrant, summarize, weekdays, weekOfMonth, type Entry, type LeaveEmployee,
} from '@/lib/leave';

const H2027 = new Set(['2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-07-19',
  '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27']);
const person = (id: string, hired_on = '2020-01-01', extra: Partial<LeaveEmployee> = {}): LeaveEmployee =>
  ({ id, name: `가상${id}`, position: '', hired_on, left_on: null, leave_exempt: null, ...extra });
const YEAR = Array.from({ length: 12 }, (_, i) => i + 1);

describe('조기퇴근 날짜는 2027 연차관리대장과 같다', () => {
  const ledger: Record<number, [number[], number[]]> = {
    1: [[8, 15, 22], [25, 26]], 2: [[5, 12, 19], [22, 23]], 3: [[5, 12, 19], [22, 23]], 4: [[2, 9, 16, 23], [26, 27]],
    5: [[7, 14, 21], [24, 25]], 6: [[4, 11, 18, 25], [28, 29]], 7: [[2, 9, 16, 23], [26, 27]], 8: [[6, 13, 20], [23, 24]],
    9: [[3, 10, 17, 24], [27, 28]], 10: [[1, 8, 15, 22], [25, 26]], 11: [[5, 12, 19], [22, 23]], 12: [[3, 10, 17, 24], [28, 29]],
  };
  it.each(YEAR)('%i월', (month) => {
    const { all, split } = earlyLeaveDays(2027, month, H2027);
    expect([all, split].map((days) => days.map((d) => Number(d.slice(8))))).toEqual(ledger[month]);
  });
  it('5주차는 월요일이 다섯 번 있는 달에만 있다', () => {
    expect(YEAR.filter((m) => weekdays(2027, m).some((d) => weekOfMonth(d) === 5))).toEqual([3, 5, 8, 11]);
  });
});

describe('조기퇴근 배정', () => {
  const staff = Array.from({ length: 15 }, (_, i) => person(String(i).padStart(2, '0')));
  const plan = planMonths(2027, YEAR, staff, H2027, []);
  it('한 사람이 1년에 54번이고, 4주차는 매달 요일이 바뀐다', () => {
    for (const { id } of staff) {
      const mine = plan.filter((e) => e.employee_id === id).map((e) => e.work_date);
      expect(mine).toHaveLength(54);
      const turns = YEAR.map((m) => earlyLeaveDays(2027, m, H2027).split.findIndex((d) => mine.includes(d)));
      expect(turns.every((t, i) => t >= 0 && (i === 0 || t !== turns[i - 1]))).toBe(true);
    }
  });
  it('4주차 두 조의 인원 차이는 한 명까지다', () => {
    const [a, b] = ['2027-01-25', '2027-01-26'].map((d) => plan.filter((e) => e.work_date === d).length);
    expect([a, b]).toEqual([8, 7]);
  });
  it('다시 배정해도 늘지 않고, 연차를 적은 날은 건드리지 않는다', () => {
    expect(planMonths(2027, YEAR, staff, H2027, plan)).toEqual([]);
    const off: Entry = { employee_id: '00', work_date: '2027-01-08', code: '연' };
    const again = planMonth(2027, 1, staff, H2027, [off]);
    expect(again.some((e) => e.employee_id === '00' && e.work_date === '2027-01-08')).toBe(false);
  });
  it('입사 전과 퇴직 뒤에는 배정하지 않는다', () => {
    const plan1 = planMonth(2027, 1, [person('n', '2027-01-20'), person('l', '2020-01-01', { left_on: '2027-01-15' })], H2027, []);
    expect(plan1.filter((e) => e.employee_id === 'n').map((e) => e.work_date)).toEqual(['2027-01-22', '2027-01-25']);
    expect(plan1.filter((e) => e.employee_id === 'l').map((e) => e.work_date)).toEqual(['2027-01-08', '2027-01-15']);
  });
  it('해가 바뀌어도 12월의 반대쪽으로 이어진다', () => {
    const next = planMonth(2028, 1, staff, new Set([...H2027, '2028-01-01']), plan);
    const december = plan.filter((e) => e.work_date === '2027-12-28').map((e) => e.employee_id);
    const { split } = earlyLeaveDays(2028, 1, H2027);
    expect(next.filter((e) => e.work_date === split[1]).map((e) => e.employee_id).sort()).toEqual(december.sort());
  });
});

describe('연차 계산값', () => {
  it.each([
    ['2010-05-01', 22, 0], // 2027-01-01 만 16년: 15 + 7
    ['1995-05-01', 25, 0], // 25일까지만
    ['2025-06-01', 15, 0], // 만 1년
    ['2024-01-01', 16, 0], // 만 3년
    ['2023-06-15', 16, 0],
    ['2026-01-01', 15, 0], // 만 1년이 되는 날
    ['2026-07-01', 8, 6], // 184일 × 15 ÷ 365 = 7.56 → 8, 월차 1~6월
    ['2026-12-31', 0.5, 11],
    ['2027-03-02', 0, 9], // 4월~12월
    ['2027-12-15', 0, 0],
  ])('%s 입사는 2027년에 정기 %d일, 월차 %d일', (hired, regular, monthly) => {
    expect(suggestGrant(person('a', hired), 2027)).toEqual({ regular, monthly });
  });
  it('대표는 빼고, 직접 정하면 그 값을 따른다', () => {
    expect(suggestGrant(person('a', '2010-01-01', { position: '대표이사' }), 2027)).toEqual({ regular: 0, monthly: 0 });
    expect(suggestGrant(person('a', '2025-06-01', { position: '대표이사', leave_exempt: false }), 2027).regular).toBe(15);
    expect(suggestGrant(person('a', '2025-06-01', { leave_exempt: true }), 2027).regular).toBe(0);
  });
});

it('차감은 사용과 예정으로 나누고, 공휴일에 남은 기록은 세지 않는다', () => {
  const e = (work_date: string, code: Entry['code']): Entry => ({ employee_id: 'a', work_date, code });
  const rows = [e('2027-01-08', '조'), e('2027-01-11', '연'), e('2027-01-12', '반'), e('2027-01-13', '결'), e('2027-01-14', '공'), e('2027-02-05', '연'), e('2027-02-08', '연')];
  expect(summarize(rows, H2027, 0, '2027-01-31')).toMatchObject({ used: 1.5, planned: 1, count: { 조: 1, 연: 2, 반: 1, 결: 1, 공: 1 } });
  expect(summarize(rows, H2027, 0.25, '2027-01-31').used).toBe(1.75);
});

it('기간과 부여 일수 입력을 확인한다', () => {
  expect(readPeriod(undefined, undefined, '2026-12-22')).toEqual({ year: 2027, month: 1 });
  expect(readPeriod(undefined, undefined, '2027-05-02')).toEqual({ year: 2027, month: 5 });
  expect(readPeriod('2028', undefined, '2027-05-02')).toEqual({ year: 2028, month: 1 });
  expect(readPeriod('abc', '13', '2027-05-02')).toEqual({ year: 2027, month: 5 });
  const form = (values: Record<string, string>) => { const f = new FormData(); for (const [k, v] of Object.entries(values)) f.set(k, v); return f; };
  expect(readGrant(form({ regular: '15', carried: '1.5' })).values).toMatchObject({ regular: 15, carried: 1.5, monthly: 0 });
  expect(readGrant(form({ regular: '-1' })).error).toContain('0부터');
  expect(readGrant(form({ regular: '열' })).error).toContain('숫자');
  expect(readGrant(form({ adjustment: '-1' })).error).toContain('이유');
});

it('2026년에 쓴 월차를 받으면 남은 일수를 이월로 계산한다', () => {
  const read = (prior_used: string, prior = 9) => { const f = new FormData(); f.set('prior_used', prior_used); f.set('carried', '3'); return readGrant(f, prior); };
  expect(read('4').values).toMatchObject({ prior_used: 4, carried: 5 });
  expect(read('0').values).toMatchObject({ prior_used: 0, carried: 9 });
  expect(read('').values).toMatchObject({ prior_used: null, carried: 0 });
  expect(read('11.5').values).toMatchObject({ prior_used: 11.5, carried: 0, adjustment: 0 }); // 더 쓴 일수는 빼지 않는다
  expect(read('4', 0).values).toMatchObject({ prior_used: null, carried: 3 }); // 2026년 입사자가 아니면 이월 칸을 그대로 쓴다
});
