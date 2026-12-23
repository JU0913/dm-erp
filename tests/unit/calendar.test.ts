import { expect, it } from 'vitest';
import { readyGroups, soonGroup } from '@/config/menu';
import { buildCalendar, calendarDays } from '@/lib/calendar';
import { attendanceText, codesFor, summarize } from '@/lib/leave';
import { checkPaper, settleBy } from '@/lib/papers';
import { buildBoard, type Task } from '@/lib/tasks';

const task = (t: Partial<Task>): Task => ({
  id: t.title!, source_key: null, employee_id: null, title: '가상', start_on: '2030-05-10', due_on: '2030-05-10', status: 'open', done_on: null, note: '', link: null, reply: null, risk: '보통', kind: 'task', at_time: null, ...t,
});
it('달력은 일요일부터 여섯 주까지 빈칸 없이 채운다', () => {
  const may = calendarDays('2030-05');
  expect([may[0], may.at(-1), may.length]).toEqual(['2030-04-28', '2030-06-01', 35]);
  expect(calendarDays('2030-06').length).toBe(42);
  expect(calendarDays('2026-02')).toHaveLength(28);
  expect(calendarDays('2030-12').at(-1)).toBe('2031-01-04');
});
it('일정은 걸친 날마다, 할 일은 마감일에 나오고, 지난 일정은 기한 지남이 되지 않는다', () => {
  const board = buildBoard([task({ title: '방문', kind: 'event', due_on: '2030-05-11', at_time: '09:00:00' }), task({ title: '서류', due_on: '2030-05-11' })], [], '2030-05-20');
  expect(board.past.map((i) => i.title)).toEqual(['방문']);
  expect(board.overdue.map((i) => i.title)).toEqual(['서류']);
  const days = buildCalendar('2030-05', board, []).filter((d) => d.items.length);
  expect(days.map((d) => [d.day, ...d.items.map((i) => i.title)])).toEqual([['2030-05-10', '방문'], ['2030-05-11', '방문', '서류']]);
});
it('근태는 연차에서 빼지 않고, 휴일근무는 쉬는 날에만 센다', () => {
  const holidays = new Set(['2030-05-06']);
  const e = (work_date: string, code: '지' | '휴' | '연') => ({ employee_id: 'a', work_date, code });
  const usage = summarize([e('2030-05-07', '지'), e('2030-05-04', '휴'), e('2030-05-06', '휴'), e('2030-05-08', '휴'), e('2030-05-09', '연'), e('2030-05-05', '연')], holidays, 0.25, '2030-12-31');
  expect(usage.used).toBe(1);
  expect(attendanceText(usage.count)).toBe('지1 휴2');
  expect(codesFor('2030-05-06', holidays)).toEqual(['휴']);
});
it('계약직은 끝나는 날이 있어야 하고, 퇴직금은 14일 안에 준다', () => {
  expect(checkPaper('contract', { contract_type: '계약직(기간 있음)', start_on: '2030-01-01' }, '2030-01-01')).toMatch('끝나는 날');
  expect(checkPaper('contract', { contract_type: '정규직(기간 없음)', start_on: '2030-01-01' }, '2030-01-01')).toBeUndefined();
  expect(checkPaper('resign', { end_on: '2029-12-31' }, '2030-01-01')).toMatch('입사일');
  expect(settleBy('2030-01-31')).toBe('2030-02-14');
});
it('준비중 메뉴는 한곳에만 모인다', () => {
  expect(readyGroups.flatMap((g) => g.items).every((i) => i.status === 'ready')).toBe(true);
  expect(soonGroup.items.length).toBeGreaterThan(0);
  expect(soonGroup.items.every((i) => i.status === 'soon' && i.section)).toBe(true);
});
