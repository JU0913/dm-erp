import { describe, expect, it } from 'vitest';
import { autoDays, isPlain, linkedRisks, pickTopic, PLAIN, planDays, REVIEW, sharedIn, usedDays } from '@/lib/tbm';
import { workItems, type WorkRecord } from '@/lib/work';

const TODAY = '2030-05-15'; // 수요일
let n = 0;
const rec = (r: Partial<WorkRecord>): WorkRecord => ({
  id: `r${++n}`, menu: 'tbm', title: '가상', status: '예정', risk: '보통', due_on: TODAY, owner_id: null, equipment_id: null, source_id: null, data: {}, note: '', paper: '필요 없음', paper_place: '',
  done_on: null, evidence: null, evidence_note: '', created_at: '2030-05-01T00:00:00Z', updated_at: '2030-05-01T00:00:00Z', ...r,
});
const topic = (title: string, weekday: string, data: WorkRecord['data'] = {}) => rec({ menu: 'tbm-topics', title, status: '사용 중', due_on: null, data: { weekday, season: '늘', category: `${weekday} 분류`, hazard: `${title} 위험`, ...data } });
const topics = [topic('월1', '월'), topic('월2', '월'), topic('화1', '화'), topic('수1', '수'), topic('목1', '목'), topic('금1', '금')];
const none = new Set<string>();

describe('TBM 주제 고르기', () => {
  it('오늘부터 다음 주 금요일까지 평일만, 쉬는 날은 빼고 채운다', () => {
    expect(autoDays(TODAY, new Set(['2030-05-17']))).toEqual(['2030-05-15', '2030-05-16', '2030-05-20', '2030-05-21', '2030-05-22', '2030-05-23', '2030-05-24']);
    expect(autoDays('2030-05-18', none)[0]).toBe('2030-05-20');
  });
  it('요일에 맞는 주제 가운데 오래 하지 않은 것부터 고른다', () => {
    const past = rec({ title: '월1', due_on: '2030-05-13', status: '완료', done_on: '2030-05-13' });
    expect(pickTopic(topics, usedDays([past]), '2030-05-20')?.title).toBe('월2');
    expect(planDays([...topics], ['2030-05-20', '2030-05-27', '2030-06-03'], none).add.map((a) => a.topic.title)).toEqual(['월1', '월2', '월1']);
  });
  it('철이 아닌 주제와 종료한 주제는 고르지 않는다', () => {
    const list = [topic('가', '수'), topic('더위', '수', { season: '여름(6~9월)' }), topic('끝', '수', {})];
    list[2].status = '종료';
    const used = new Map([['가', '2030-05-08']]);
    expect([pickTopic(list, used, '2030-05-15')?.title, pickTopic(list, used, '2030-07-17')?.title]).toEqual(['가', '더위']);
  });
  it('이미 있거나 지운 날은 두고, 이름만 있는 빈 일지는 채운다', () => {
    const plain = rec({ title: PLAIN, due_on: '2030-05-16' });
    const mine = rec({ title: PLAIN, due_on: '2030-05-20', data: { hazard: '직접 적음' } });
    const plan = planDays([...topics, plain, mine], ['2030-05-15', '2030-05-16', '2030-05-20', '2030-05-21'], new Set(['2030-05-15', '2030-05-16', '2030-05-20']));
    expect([plan.fill.map((f) => f.topic.title), plan.add.map((a) => a.day)]).toEqual([['목1'], ['2030-05-21']]);
    expect([isPlain(plain), isPlain(mine), isPlain({ ...plain, status: '완료' })]).toEqual([true, false, false]);
  });
  it('주제가 없으면 아무것도 넣지 않는다', () => { expect(planDays([], [TODAY], none)).toEqual({ add: [], fill: [] }); });
});
describe('위험성평가와 잇기', () => {
  const lift = topic('리프트 확인', '월', { words: '리프트, 깔림' });
  const low = rec({ menu: 'risk-assessments', title: '하체 정비', data: { hazard: '리프트에서 떨어짐', level: '낮음' } });
  const high = rec({ menu: 'risk-assessments', title: '리프트 작업', data: { hazard: '깔림', level: '높음' } });
  const other = rec({ menu: 'risk-assessments', title: '도장', data: { hazard: '시너', level: '높음' } });
  it('주제의 말이 들어 있는 평가만, 높은 위험부터 보여준다', () => {
    const day = rec({ title: '리프트 확인' });
    expect(linkedRisks(day, [lift, low, high, other]).map((l) => l.key)).toEqual([high.id, low.id]);
    expect(linkedRisks(rec({ title: '직접 쓴 주제' }), [lift, high])).toEqual([]);
  });
  it('마친 TBM만 위험을 나눈 기록이 된다', () => {
    const [done, open] = [rec({ title: '리프트 확인', status: '완료', done_on: TODAY }), rec({ title: '리프트 확인' })];
    expect(sharedIn(high, [lift, done, open]).map((r) => r.id)).toEqual([done.id]);
    expect(sharedIn(other, [lift, done])).toEqual([]);
  });
  it('금요일 회의에는 최근 아차사고, 이번 주에 찾은 위험, 끝나지 않은 개선조치가 나온다', () => {
    const near = rec({ menu: 'near-miss', title: '미끄러짐', data: { on: '2030-05-10' } });
    const old = rec({ menu: 'near-miss', title: '옛일', data: { on: '2030-01-10' } });
    const found = rec({ due_on: '2030-05-14', data: { found: '전선 벗겨짐' } });
    const action = rec({ menu: 'risk-actions', title: '가림막 설치', due_on: '2030-05-30' });
    const closed = rec({ menu: 'risk-actions', title: '끝난 일', status: '완료', done_on: TODAY });
    expect(linkedRisks(rec({ due_on: '2030-05-17', data: { category: REVIEW } }), [near, old, found, action, closed]).map((l) => l.label)).toEqual(['아차사고', 'TBM에서 찾음', '개선조치']);
  });
});
it('할 일에는 TBM이 날마다가 아니라 한 주에 하나만 나온다', () => {
  const list = ['2030-05-13', '2030-05-14', '2030-05-17', '2030-05-20'].map((due_on) => rec({ due_on }));
  expect(workItems(list).map((i) => [i.due, i.href])).toEqual([['2030-05-17', '/work/tbm?w=2030-05-13'], ['2030-05-20', '/work/tbm?w=2030-05-20']]);
});
