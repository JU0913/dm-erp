import { expect, it } from 'vitest';
import { accidentRoutines, checkAccident, reportDue, type Accident } from '@/lib/accidents';

const base: Accident = {
  id: '00000000-0000-4000-8000-000000000001', employee_id: null, victim: '가상사고', occurred_on: '2030-01-31', occurred_time: null, place: '', injury: '', description: '가상 내용', cause: '', prevention: '',
  absence: '3일 이상', rest_days: null, claim: '신청 전', applied_on: null, decided_on: null, reported_on: null, evidence: '', note: '',
};
it('조사표 기한은 사고가 난 날부터 1개월이고, 냈거나 필요 없으면 없다', () => {
  expect(reportDue(base)).toBe('2030-02-28');
  expect(reportDue({ ...base, occurred_on: '2026-12-10', absence: '확인 중' })).toBe('2027-01-10');
  expect(reportDue({ ...base, reported_on: '2030-02-01' })).toBeUndefined();
  expect(reportDue({ ...base, absence: '3일 미만' })).toBeUndefined();
  expect(reportDue({ ...base, claim: '불승인' })).toBeUndefined();
});
it('할 일은 쉬는 날이면 앞 평일까지이고, 이름을 드러내지 않는다', () => {
  const [task] = accidentRoutines([{ ...base, occurred_on: '2026-12-10' }], new Set<string>());
  expect(task).toMatchObject({ by: '2027-01-08', due: '2027-01-10', recorded: true });
  expect(task.title + task.guide).not.toContain('가상사고');
});
it('날짜의 앞뒤가 맞는지 확인한다', () => {
  const today = '2030-03-01';
  expect(checkAccident(base, today)).toBeUndefined();
  expect(checkAccident({ ...base, occurred_on: '2030-03-02' }, today)).toMatch('오늘보다 뒤');
  expect(checkAccident({ ...base, reported_on: '2030-01-30' }, today)).toMatch('조사표 낸 날');
  expect(checkAccident({ ...base, applied_on: '2030-02-10', decided_on: '2030-02-09' }, today)).toMatch('신청한 날보다');
  expect(checkAccident({ ...base, rest_days: NaN }, today)).toMatch('숫자');
});
