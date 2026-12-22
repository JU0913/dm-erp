import { describe, expect, it } from 'vitest';
import { splitLeave, type Entry, type Grant, type LeaveEmployee } from '@/lib/leave';
import { noticeInput, noticeTemplate, parseNoticeKey, refineNotices, type NoticeData } from '@/lib/notices';
import { leaveNotices, type Notice, type Task } from '@/lib/tasks';
import { isTaskLink } from '@/lib/task-links';

const ID = '00000000-0000-4000-8000-000000000000';
const employee: LeaveEmployee = { id: ID, name: '가상직원', position: '', hired_on: '2026-03-16', left_on: null, leave_exempt: null };
const grant: Grant = { regular: 12, monthly: 2, carried: 5, adjustment: 0, note: '', prior_used: null };
const e = (work_date: string, code: Entry['code']): Entry => ({ employee_id: ID, work_date, code });
const none = new Set<string>();
const data = (extra: Partial<NoticeData>): NoticeData => ({ employee, team: '판금부 과장', grant, entries: [], holidays: none, earlyLeave: 0.25, received: {}, today: '2027-02-16', ...extra });
const key = (kind: string) => parseNoticeKey(`leave:${kind}:${ID}`)!;

it('할 일의 key를 양식과 연결한다', () => {
  expect(['monthly-1', 'monthly-2', 'monthly-3', 'monthly-4', '2027-1', '2027-2'].map((k) => noticeTemplate(key(k)))).toEqual(
    ['leave_monthly_1', 'leave_monthly_2', 'leave_monthly_1', 'leave_monthly_2', 'leave_annual_1', 'leave_annual_2']);
  for (const bad of ['leave:monthly-5:' + ID, 'leave:2027-3:' + ID, 'x', `leave:2027-1:${ID}' or 1`]) expect(parseNoticeKey(bad)).toBeUndefined();
});

it('먼저 끝나는 월차부터 쓴 것으로 나눈다', () => {
  const entries = [e('2027-01-04', '연'), e('2027-01-08', '조'), e('2027-03-17', '연')];
  const split = splitLeave(employee, grant, entries, none, 0.25, 2027, '2027-12-31', '2027-12-31');
  expect(split).toEqual({ until: '2027-03-15', old: { granted: 7, used: 1.25, planned: 0 }, annual: { granted: 12, used: 1, planned: 0 } });
  // 아직 생기지 않은 월차는 쓸 수 없어 연차에서 뺀다.
  const early = splitLeave(employee, { ...grant, carried: 0 }, [e('2027-01-04', '연')], none, 0.25, 2027, '2027-12-31', '2027-12-31');
  expect([early.old.used, early.annual.used]).toEqual([0, 1]);
});

describe('통지서에 채우는 값', () => {
  it('2026년에는 쓴 일수를 알 수 없어 비워 둔다', () => {
    expect(noticeInput(key('monthly-1'), data({ today: '2026-12-22' }))).toMatchObject({
      name: '가상직원', department: '판금부 과장', kind: '정기 촉구', period_start: '2026-03-16', period_end: '2027-03-15',
      granted: '9', used: null, remaining: null, designate_by: '2027-02-15',
    });
  });
  it('추가 촉구는 앞 촉구서를 받은 뒤에 생긴 월차만 다룬다', () => {
    expect(noticeInput(key('monthly-3'), data({ received: { 1: '2026-12-22' } }))).toMatchObject({ kind: '추가 촉구', granted: '2', used: '0', remaining: '2', designate_by: '2027-03-05' });
  });
  it('연차 촉구는 예정된 조기퇴근을 따로 적고, 지정 통보는 그것을 뺀 일수다', () => {
    const entries = [e('2027-05-03', '연'), e('2027-08-06', '조'), e('2027-08-13', '조')];
    const old = { ...employee, hired_on: '2020-01-01' };
    const g = { ...grant, regular: 18, monthly: 0, carried: 0 };
    expect(noticeInput(key('2027-1'), data({ employee: old, grant: g, entries, today: '2027-07-01' }))).toMatchObject({
      kind: '정기 촉구 (2027년 연차)', granted: '18', used: '1', remaining: '17', planned: '0.5', period_end: '2027-12-31', designate_by: '2027-10-31' });
    expect(noticeInput(key('2027-2'), data({ employee: old, grant: g, entries, today: '2027-07-20', received: { 1: '2027-07-02' } }))).toMatchObject({
      first_received_on: '2027-07-02', reply_by: '2027-07-12', unset: '16.5' });
  });
  it('부여 일수를 확정하지 않았으면 일수를 비운다', () => {
    expect(noticeInput(key('2027-1'), data({ grant: undefined, today: '2027-07-01' }))).toMatchObject({ granted: null, used: null, remaining: null });
  });
});

it('할 일에는 앱 안의 만들어진 화면만 연결할 수 있다', () => {
  for (const ok of ['/hr/leave', '/documents/new?template=employment_cert']) expect(isTaskLink(ok)).toBe(true);
  for (const bad of ['https://example.test', '//example.test', '/soon/hr-1', '/documents/new?template=../x']) expect(isTaskLink(bad)).toBe(false);
});

describe('할 일에서 빼고 더하는 규칙', () => {
  const old = { ...employee, hired_on: '2020-01-01' };
  const g = { ...grant, regular: 2, monthly: 0, carried: 0 };
  const july = '2027-07-20';
  const row = (k: string, extra: Partial<Task> = {}) => ({ source_key: `leave:${k}:${ID}`, status: 'done' as const, done_on: '2027-07-05', reply: null, ...extra });
  const run = (entries: Entry[], closed: ReturnType<typeof row>[], today = july, who = old, given: Grant | undefined = g) =>
    refineNotices(leaveNotices(who, today, none), closed, () => ({ employee: who, grant: given, entries, holidays: none, earlyLeave: 0.25 }), today);
  const keys = (list: Notice[]) => list.map((n) => n.key.split(':')[1]);

  it('계획만 있고 아직 안 쓴 연차는 남은 것이라 1차를 보낸다', () => {
    const list = run([e('2027-11-01', '연'), e('2027-11-02', '연')], [], '2027-07-01');
    expect(keys(list)).toEqual(['2027-1', '2027-2']);
    expect(list[0].days).toEqual({ unused: 2, fixed: 2 });
  });
  it('이미 다 쓴 직원은 1차와 2차에서 빠진다', () => {
    expect(run([e('2027-03-02', '연'), e('2027-03-03', '연')], [])).toEqual([]);
  });
  it('부여를 확정하지 않은 직원은 빼지 않는다', () => {
    expect(keys(refineNotices(leaveNotices(old, july, none), [], () => ({ employee: old, entries: [], holidays: none, earlyLeave: 0 }), july))).toEqual(['2027-1', '2027-2']);
  });
  it('1차를 받으면 10일 동안 계획서 확인이 나오고, 2차는 그다음 날부터다', () => {
    const list = run([], [row('2027-1')]);
    expect(list.map((n) => [n.key.split(':')[1], n.from, n.due])).toEqual([['2027-1r', '2027-07-05', '2027-07-15'], ['2027-2', '2027-07-16', '2027-10-31']]);
    expect(list[0].title).toBe('사용 계획서 확인 · 가상직원');
  });
  it('계획서를 모두 냈거나 1차가 필요 없었으면 2차에서 빠지고, 안 냈으면 남는다', () => {
    expect(run([], [row('2027-1'), row('2027-1r', { reply: 'full' })])).toEqual([]);
    expect(run([], [row('2027-1', { status: 'skipped' })])).toEqual([]);
    for (const reply of ['none', 'partial'] as const) expect(keys(run([], [row('2027-1'), row('2027-1r', { reply })]))).toEqual(['2027-2']);
  });
  it('2026년 입사자의 이월이 0이면 다 썼는지 알 수 없어 빼지 않는다', () => {
    const zero = { ...grant, carried: 0, monthly: 0 };
    expect(keys(run([], [], '2027-01-04', employee, zero))).toContain('monthly-2');
  });
  it('2026년에 쓴 월차를 적으면 12월에도 남은 일수를 알고, 모두 썼으면 1차와 2차가 사라진다', () => {
    const day = '2026-12-22';
    const list = (prior_used: number | null) => run([], [], day, employee, { ...grant, carried: prior_used === null ? 0 : 9 - prior_used, prior_used });
    expect(list(null)[0]).toMatchObject({ target: '2026년 4월~12월에 생긴 월차 9일', needsPrior: true, days: undefined });
    expect(list(4)[0]).toMatchObject({ days: { unused: 5, fixed: 0 }, needsPrior: false });
    expect(keys(list(9))).toEqual(['monthly-3', 'monthly-4', '2027-1', '2027-2']);
    expect(list(9)[0].target).toBe('2027년 1월~2월에 생긴 월차 2일');
    // 1월에 새 월차가 생겨도 1차·2차 대상으로 되살아나지 않는다.
    expect(keys(run([], [], '2027-01-20', employee, { ...grant, carried: 0, prior_used: 9 }))).not.toContain('monthly-2');
    expect(noticeInput(key('monthly-1'), data({ today: day, grant: { ...grant, carried: 5, prior_used: 4 } }))).toMatchObject({ granted: '9', used: '4', remaining: '5' });
  });
  it('지정 통보서는 정할 일수만큼 줄을 만든다', () => {
    const input = noticeInput(key('2027-2'), data({ employee: old, grant: { ...g, regular: 2.5 }, today: july }));
    expect((input.days as { amount: string }[]).map((d) => d.amount)).toEqual(['1', '1', '0.5']);
  });
});
