import { describe, expect, it } from 'vitest';
import { splitLeave, type Entry, type Grant, type LeaveEmployee } from '@/lib/leave';
import { noticeInput, noticeTemplate, parseNoticeKey, type NoticeData } from '@/lib/notices';
import { isTaskLink } from '@/lib/task-links';

const ID = '00000000-0000-4000-8000-000000000000';
const employee: LeaveEmployee = { id: ID, name: '가상직원', position: '', hired_on: '2026-03-16', left_on: null, leave_exempt: null };
const grant: Grant = { regular: 12, monthly: 2, carried: 5, adjustment: 0, note: '' };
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
