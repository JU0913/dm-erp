import { describe, expect, it } from 'vitest';
import { anniversaryDays, describeGrant, type LeaveEmployee } from '@/lib/leave';
import { addMonths } from '@/lib/dates';
import { buildBoard, leaveNotices, type Task } from '@/lib/tasks';

const HOLIDAYS = new Set(['2026-12-25']);
const TODAY = '2026-12-22';
const person = (hired_on: string, extra: Partial<LeaveEmployee> = {}): LeaveEmployee =>
  ({ id: 'a', name: '가상직원', position: '', hired_on, left_on: null, leave_exempt: null, ...extra });
const dates = (hired: string) => leaveNotices(person(hired), TODAY, HOLIDAYS).map((n) => [n.start, n.due, n.by]);

describe('촉구 기한은 회사 기한표와 같다', () => {
  it('1년 미만 직원은 월차 4번과 그 해 연차 2번', () => {
    expect(dates('2026-03-16')).toEqual([
      ['2026-12-16', '2026-12-25', '2026-12-24'], // 마감이 공휴일이라 하루 앞당긴다
      [null, '2027-02-15', '2027-02-15'],
      ['2027-02-16', '2027-02-20', '2027-02-19'],
      [null, '2027-03-05', '2027-03-05'],
      ['2027-07-01', '2027-07-10', '2027-07-09'],
      [null, '2027-10-31', '2027-10-29'],
    ]);
    expect(dates('2026-03-13')[0]).toEqual(['2026-12-13', '2026-12-22', '2026-12-22']);
  });
  it('1년이 지난 직원은 연차 2번만, 대표와 그 전에 퇴직하는 직원은 없다', () => {
    expect(dates('2012-01-02')).toHaveLength(2);
    expect(leaveNotices(person('2012-01-02', { position: '대표이사' }), TODAY, HOLIDAYS)).toEqual([]);
    expect(leaveNotices(person('2012-01-02', { left_on: '2027-08-01' }), TODAY, HOLIDAYS)).toHaveLength(1);
  });
  it('올해 입사자는 그 해 연차가 없어 월차만 나온다', () => {
    expect(leaveNotices(person('2027-04-01'), '2027-05-01', HOLIDAYS).map((n) => n.title)).toHaveLength(4);
  });
  it('말일은 엑셀 EDATE처럼 그 달 마지막 날로 맞춘다', () => {
    expect([addMonths('2027-05-31', -3), addMonths('2026-10-31', 1), addMonths('2027-01-15', -1)]).toEqual(['2027-02-28', '2026-11-30', '2026-12-15']);
  });
});

it('급한 순서로 나누고, 처리한 기한은 다시 나오지 않는다', () => {
  const notices = [...leaveNotices(person('2026-03-16'), TODAY, HOLIDAYS), ...leaveNotices(person('2026-02-10', { id: 'b' }), TODAY, HOLIDAYS)];
  const task = (extra: Partial<Task>): Task => ({ id: 't', source_key: null, employee_id: null, title: '가상 일', start_on: null, due_on: '2026-12-30', status: 'open', done_on: null, note: '', link: null, reply: null, ...extra });
  const board = buildBoard([task({}), task({ id: 'd', source_key: 'leave:monthly-1:a', status: 'done', done_on: TODAY })], notices, TODAY);
  expect(board.overdue.map((i) => i.ref)).toEqual(['leave:monthly-1:b']);
  expect(board.now.map((i) => i.ref)).toEqual(['t']);
  expect(board.closed.map((i) => i.ref)).toEqual(['d']);
  expect(Object.values(board).flat().filter((i) => i.ref === 'leave:monthly-1:a')).toEqual([]);
});

it('부여 내역과 입사일 기준 일수를 보여준다', () => {
  expect(describeGrant({ regular: 21, monthly: 0, carried: 7.5, adjustment: -1, note: '' })).toBe('정기 21 + 이월 7.5 − 조정 1');
  expect(anniversaryDays(person('2012-01-02'), 2027)).toEqual({ day: '2027-01-02', days: 22 });
  expect(anniversaryDays(person('2013-08-05'), 2027)?.days).toBe(21);
  expect(anniversaryDays(person('2027-01-02'), 2027)).toBeUndefined();
});
