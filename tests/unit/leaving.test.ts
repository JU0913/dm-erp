import { describe, expect, it } from 'vitest';
import { leavingKey, leavingRoutines, leavingSteps } from '@/lib/leaving';
import { isLegal } from '@/lib/office';
import { buildBoard } from '@/lib/tasks';
import type { WorkRecord } from '@/lib/work';

const id = '11111111-1111-4111-8111-111111111111';
const person = { id, name: '가상직원', left_on: '2026-12-31' };
const none = { papers: [], tasks: [], records: [], holidays: new Set(['2027-01-01']) };
const paper = { employee_id: id, kind: 'resign' as const, reason: '본인 사정', signed_on: '2026-12-30' };
const report = { menu: 'insurance', status: '완료', done_on: '2027-01-05', data: { type: '상실', person: '가상직원' } } as unknown as WorkRecord;

describe('퇴사 처리', () => {
  it('퇴직일이 적히면 사직서, 상실신고, 급여·퇴직금을 챙기고 퇴사 전에도 할 일에 나온다', () => {
    const steps = leavingSteps(person, none);
    expect(steps.map((s) => [s.step, s.by, s.done])).toEqual([['letter', '2026-12-31', undefined], ['insurance', '2027-01-14', undefined], ['pay', '2027-01-14', undefined]]);
    const board = buildBoard([], [], '2026-12-30', leavingRoutines([person], none));
    expect(board.now.map((i) => i.title).sort()).toEqual(['4대보험 상실신고 · 가상직원', '남은 급여와 퇴직금 주기 · 가상직원', '사직서 받기 · 가상직원']);
    expect(board.now.filter((i) => isLegal(i, new Set())).length).toBe(3);
    expect(leavingRoutines([{ ...person, left_on: null }, { ...person, left_on: '2025-03-31' }], none)).toEqual([]);
  });
  it('마감이 쉬는 날이면 앞 평일로 당긴다', () => {
    expect(leavingSteps({ ...person, left_on: '2027-01-02' }, none).map((s) => [s.by, s.due])).toEqual([['2026-12-31', '2027-01-02'], ['2027-01-15', '2027-01-16'], ['2027-01-15', '2027-01-16']]);
  });
  it('기록하면 체크되고, 취소할 수 있는 것은 할 일로 처리한 것뿐이다', () => {
    const task = { id: 't', source_key: `leaving:pay:${id}`, status: 'done' as const, done_on: '2027-01-08', note: '' };
    const steps = leavingSteps(person, { ...none, papers: [paper], records: [report], tasks: [task] });
    expect(steps.map((s) => [Boolean(s.done), s.taskId])).toEqual([[true, undefined], [true, undefined], [true, 't']]);
    expect(leavingRoutines([person], { ...none, papers: [paper], records: [report], tasks: [task] })).toEqual([]);
    expect(leavingSteps(person, { ...none, records: [{ ...report, data: { type: '취득', person: '가상직원' } }] })[1].done).toBeUndefined();
  });
  it('스스로 그만둔 것이 아니거나 사직서를 볼 권한이 없으면 사직서를 묻지 않는다', () => {
    expect(leavingSteps(person, { ...none, papers: [{ ...paper, reason: '계약 만료', signed_on: null }] }).map((s) => s.step)).toEqual(['insurance', 'pay']);
    expect(leavingSteps(person, { ...none, papers: null }).map((s) => s.step)).toEqual(['insurance', 'pay']);
    expect(leavingKey(`leaving:insurance:${id}`)).toEqual({ hire: false, step: 'insurance', employeeId: id });
    expect(leavingKey('training:x:1')).toBeUndefined();
  });
});
