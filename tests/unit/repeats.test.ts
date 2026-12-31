import { describe, expect, it } from 'vitest';
import { careOf, careType, carName } from '@/lib/cars';
import { currentDay, everyText, isTurn, readRepeat, repeatKey, repeatRoutines, type Repeat } from '@/lib/repeats';
import { simpleDone, simpleOpen } from '@/lib/simple';
import { buildBoard, type Task } from '@/lib/tasks';
import { workItems, type WorkRecord } from '@/lib/work';

const week: Repeat = { id: '11111111-1111-4111-8111-111111111111', title: '가상 잔액 보고', every: 'week', start_on: '2026-12-31', ended_on: null };
const month: Repeat = { ...week, id: '22222222-2222-4222-8222-222222222222', title: '가상 관리비 확인', every: 'month', start_on: '2027-01-31' };
const none = new Set<string>();
describe('되풀이되는 간단 할 일', () => {
  it('아직이면 첫날, 안 했으면 마지막으로 돌아온 날, 했으면 다음 날', () => {
    expect(currentDay(week, '2026-12-30', none)).toBe('2026-12-31');
    expect(currentDay(week, '2027-01-02', none)).toBe('2026-12-31');
    expect(currentDay(week, '2027-01-09', none)).toBe('2027-01-07'); // 놓친 12.31은 쌓지 않는다
    expect(currentDay(week, '2027-01-07', new Set([repeatKey(week.id, '2027-01-07')]))).toBe('2027-01-14');
    expect(currentDay(week, '2026-12-30', new Set([repeatKey(week.id, '2026-12-31')]))).toBe('2027-01-07'); // 미리 체크
  });
  it('31일에 시작한 달 반복은 짧은 달에 마지막 날', () => {
    expect(currentDay(month, '2027-02-27', new Set([repeatKey(month.id, '2027-01-31')]))).toBe('2027-02-28');
    expect(currentDay(month, '2027-03-05', none)).toBe('2027-02-28');
    expect(currentDay(month, '2027-03-31', none)).toBe('2027-03-31');
    expect([isTurn(month, '2027-02-28'), isTurn(month, '2027-02-27'), isTurn(week, '2027-01-01'), isTurn(week, '2026-12-24')]).toEqual([true, false, false, false]);
  });
  it('그만하면 나오지 않는다', () => { expect(currentDay({ ...week, ended_on: week.start_on }, '2027-02-01', none)).toBeUndefined(); });
  it('적은 말에서 반복을 알아낸다', () => {
    const today = '2026-12-31'; // 목요일
    expect(readRepeat('목요일마다 잔액 보고', today)).toEqual({ every: 'week', day: '2026-12-31' });
    expect(readRepeat('매주 월요일 청소', today)).toEqual({ every: 'week', day: '2027-01-04' });
    expect(readRepeat('매달 25일 관리비', today)).toEqual({ every: 'month', day: '2027-01-25' });
    expect(readRepeat('매월 말일 마감', today)).toEqual({ every: 'month', day: '2026-12-31' });
    expect(readRepeat('매달 관리비 확인', today)).toEqual({ every: 'month', day: today });
    expect(readRepeat('목요일에 전화하기', today)).toBeUndefined();
    expect([everyText('week', today), everyText('month', today)]).toEqual(['매주 목요일', '매달 31일']);
  });
  it('홈 카드에는 간단 할 일만, 끝낸 것은 따로', () => {
    const task = (id: string, more: Partial<Task>): Task => ({ id, source_key: null, employee_id: null, title: id, start_on: '2026-12-31', due_on: '2026-12-31', status: 'open', done_on: null, note: '', link: null, reply: null, risk: '보통', kind: 'task', at_time: null, ...more });
    const tasks = [task('전화', { simple: true, due_on: '2026-12-30', start_on: '2026-12-30' }), task('큰일', {}), task('어제 것', { simple: true, status: 'done', done_on: '2026-12-30' }), task('오늘 것', { simple: true, status: 'done', done_on: '2026-12-31' })];
    const board = buildBoard(tasks, [], '2026-12-31', repeatRoutines([week], '2026-12-31', none));
    expect(simpleOpen(board).map((i) => [i.title, i.day, i.repeat])).toEqual([['전화', '2026-12-30', false], ['가상 잔액 보고', '2026-12-31', true]]);
    expect(simpleDone(board, '2026-12-31').map((i) => i.title)).toEqual(['오늘 것']);
    expect(simpleDone(board)).toHaveLength(2);
  });
});

describe('법인차량', () => {
  const rec = (id: string, more: Partial<WorkRecord>): WorkRecord => ({ id, menu: 'car-care', title: id, status: '완료', risk: '보통', due_on: null, owner_id: null, equipment_id: 'car', source_id: null, data: {}, note: '', done_on: '2026-12-01', created_at: '2026-12-01T00:00:00Z', ...more } as WorkRecord);
  it('구분마다 마지막 것과 다음 것', () => {
    const list = [rec('a', { data: { type: '오일 교환' }, done_on: '2026-05-01' }), rec('b', { data: { type: '오일 교환' }, done_on: '2026-11-01' }), rec('c', { data: { type: '보험 가입·갱신' }, status: '예정', done_on: null, due_on: '2027-03-01' }), rec('d', { data: { type: '오일 교환' }, equipment_id: 'other' })];
    const care = careOf(list, 'car');
    expect([care.last('오일 교환')?.id, care.next('보험 가입·갱신')?.id, care.next('오일 교환')?.id]).toEqual(['b', 'c', undefined]);
    // 보험 만기를 적었으면 차량 목록의 만료일로 또 알리지 않는다
    const car = rec('car', { menu: 'vehicles', title: '가상차', status: '사용 중', done_on: null, due_on: '2027-03-01', equipment_id: null, data: { type: '회사 차량', car_no: '12가3456' } });
    expect(workItems([car, ...list]).map((i) => i.ref)).toEqual(['work:c']);
    expect(workItems([car]).map((i) => i.ref)).toEqual(['work:car']);
    expect(carName(car)).toBe('가상차 12가3456');
  });
  it('말에서 구분을 고른다', () => { expect(['엔진오일 교환', '엔진오일 교체', '타이어 교체', '자동차보험 갱신', '범퍼 수리', '종합검사'].map(careType)).toEqual(['오일 교환', '오일 교환', '부품·타이어 교체', '보험 가입·갱신', '수리', '자동차 검사']); });
});
