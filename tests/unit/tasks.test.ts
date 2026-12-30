import { describe, expect, it } from 'vitest';
import { anniversaryDays, describeGrant, type LeaveEmployee } from '@/lib/leave';
import { addMonths } from '@/lib/dates';
import { buildBoard, byDday, confirmMonth, dday, leaveNotices, monthlyConfirms, urgency, whenText, type Item, type Risk, type Task } from '@/lib/tasks';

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
  it('줄 날은 기간의 첫 평일이고, 2차는 회신 기한이 지난 첫 평일이다', () => {
    const list = leaveNotices(person('2026-03-16'), TODAY, HOLIDAYS);
    expect(list.map((n) => n.from)).toEqual(['2026-12-16', '2026-12-28', '2027-02-16', '2027-03-01', '2027-07-01', '2027-07-12']);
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
  const task = (extra: Partial<Task>): Task => ({ id: 't', source_key: null, employee_id: null, title: '가상 일', start_on: null, due_on: '2026-12-30', status: 'open', done_on: null, note: '', link: null, reply: null, risk: '보통', kind: 'task' as const, at_time: null, ...extra });
  const board = buildBoard([task({}), task({ id: 'd', source_key: 'leave:monthly-1:a', status: 'done', done_on: TODAY })], notices, TODAY);
  expect(board.overdue.map((i) => i.ref)).toEqual(['leave:monthly-1:b']);
  expect(board.now.map((i) => i.ref)).toEqual(['leave:monthly-2:b', 't']); // 위험도가 높은 통지서가 먼저
  expect(board.closed.map((i) => i.ref)).toEqual(['d']);
  expect(Object.values(board).flat().filter((i) => i.ref === 'leave:monthly-1:a')).toEqual([]);
});

it('부여 내역과 입사일 기준 일수를 보여준다', () => {
  expect(describeGrant({ regular: 21, monthly: 0, carried: 7.5, adjustment: -1, note: '', prior_used: null })).toBe('정기 21 + 이월 7.5 − 조정 1');
  expect(anniversaryDays(person('2012-01-02'), 2027)).toEqual({ day: '2027-01-02', days: 22 });
  expect(anniversaryDays(person('2013-08-05'), 2027)?.days).toBe(21);
  expect(anniversaryDays(person('2027-01-02'), 2027)).toBeUndefined();
});

it('마감이 가까운 일이 먼저 나오고, 남은 날을 알려준다', () => {
  const task = (id: string, start_on: string, due_on: string, risk: Risk = '보통'): Task => ({ id, source_key: null, employee_id: null, title: id, start_on, due_on, status: 'open', done_on: null, note: '', link: null, reply: null, risk, kind: 'task', at_time: null });
  const board = buildBoard([task('늦은 마감', '2026-12-01', '2027-01-20'), task('빠른 마감', '2026-12-20', '2026-12-24'), task('아직', '2026-12-28', '2026-12-29')], [], TODAY);
  expect(board.now.map((i) => i.title)).toEqual(['빠른 마감', '늦은 마감']);
  expect(board.soon.map((i) => i.title)).toEqual(['아직']);
  expect(whenText(board.now[0])).toBe('2026년 12월 20일(일) 시작 · 2026년 12월 24일(목) 마감');
  const at = (by: string): Item => ({ ref: 'x', title: 'x', risk: '보통', from: null, by, due: by });
  expect(['2026-12-21', '2026-12-22', '2026-12-24', '2026-12-31'].map((d) => urgency(at(d), TODAY))).toEqual(['기한 지남', '오늘 마감', '임박 D-2', 'D-9']);
  expect(['2026-12-20', '2026-12-22', '2026-12-24', '2026-12-31'].map((d) => dday(at(d), TODAY))).toEqual(['D+2', 'D-Day', 'D-2', 'D-9']);
  expect([{ ...at('2026-12-31'), risk: '높음' as Risk }, at('2026-12-24'), { ...at('2026-12-24'), risk: '높음' as Risk }].sort(byDday).map((i) => [i.by, i.risk])).toEqual([['2026-12-24', '높음'], ['2026-12-24', '보통'], ['2026-12-31', '높음']]);
});

it('3일 안에 마감인 일, 위험도, 마감일 순서로 매긴다', () => {
  const task = (id: string, due_on: string, risk: Risk): Task => ({ id, source_key: null, employee_id: null, title: id, start_on: '2026-12-01', due_on, status: 'open', done_on: null, note: '', link: null, reply: null, risk, kind: 'task', at_time: null });
  const { now } = buildBoard([task('보통 1월', '2027-01-05', '보통'), task('높음 2월', '2027-02-01', '높음'), task('낮음 내일', '2026-12-23', '낮음'), task('높음 모레', '2026-12-24', '높음'), task('높음 1월', '2027-01-10', '높음')], [], TODAY);
  expect(now.map((i) => i.title)).toEqual(['높음 모레', '낮음 내일', '높음 1월', '높음 2월', '보통 1월']);
});

describe('월별 확인서 서명', () => {
  const at = (today: string, off = new Set(['2027-05-03', '2027-05-05'])) => monthlyConfirms(today, off).map((r) => [r.key, r.from, r.by, r.due]);
  it('2026년 12월분부터, 그 달 마지막 평일에 시작해 다음 달 5일까지', () => {
    expect(at('2026-12-23')).toEqual([['confirm:2026-12', '2026-12-31', '2027-01-05', '2027-01-05'], ['confirm:2027-01', '2027-01-29', '2027-02-05', '2027-02-05']]);
    expect(monthlyConfirms('2026-12-31', new Set()).map((r) => r.href)).toEqual(['/hr/links', '/documents/new?leave=2027-01']); // 2026년 기록은 엑셀에 있다
  });
  it('5일이 쉬는 날이면 앞 평일까지', () => {
    const list = at('2027-05-01');
    expect(list.find(([key]) => key === 'confirm:2027-04')).toEqual(['confirm:2027-04', '2027-04-30', '2027-05-04', '2027-05-05']);
    expect(list.find(([key]) => key === 'confirm:2027-05')?.[2]).toBe('2027-06-04'); // 6월 5일은 토요일
  });
  it('처리한 달은 다시 나오지 않고, 놓친 달은 기한 지남으로 남는다', () => {
    const done: Task = { id: 'd', source_key: 'confirm:2027-01', employee_id: null, title: 'x', start_on: null, due_on: '2027-02-05', status: 'done', done_on: '2027-02-03', note: '', link: null, reply: null, risk: '보통', kind: 'task' as const, at_time: null };
    const board = buildBoard([done], [], '2027-03-10', monthlyConfirms('2027-03-10', new Set()));
    expect(board.overdue.map((i) => i.ref)).toEqual(['confirm:2026-12', 'confirm:2027-02']);
    expect(board.soon.map((i) => i.ref)).toEqual(['confirm:2027-03']);
    expect(board.closed.map((i) => i.ref)).toEqual(['d']);
  });
  it('key에서 달을 읽는다', () => {
    expect([confirmMonth('confirm:2027-01'), confirmMonth('confirm:2027-13'), confirmMonth('leave:2027-1:x')]).toEqual(['2027-01', undefined, undefined]);
  });
});
