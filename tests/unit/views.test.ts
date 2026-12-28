import { describe, expect, it } from 'vitest';
import { REGISTERS, type Register, type RegisterKey } from '@/config/registers';
import { VIEWS } from '@/config/views';
import { DEFAULT_ORDER, anniversaries, byRank, departmentOf, groupStaff, readStaffOrder, tenure } from '@/lib/staff';
import { boardColumns, clocks, dday, missedDays, mondayOf, monthCells, periodBars, riskGroups, tradeOf, weekOf, weekRows } from '@/lib/views';
import type { WorkRecord } from '@/lib/work';

const TODAY = '2030-05-15'; // 수요일
const rec = (r: Partial<WorkRecord>): WorkRecord => ({
  id: r.title ?? 'x', menu: 'patrol', title: '가상', status: '예정', risk: '보통', due_on: TODAY, owner_id: null, equipment_id: null, source_id: null, data: {}, note: '', paper: '필요 없음', paper_place: '',
  done_on: null, evidence: null, evidence_note: '', created_at: '2030-05-01T00:00:00Z', updated_at: '2030-05-01T00:00:00Z', ...r,
});
const done = (day: string, r: Partial<WorkRecord> = {}) => rec({ status: '완료', done_on: day, due_on: day, evidence: '직접 확인', ...r });

it('모든 메뉴에 화면이 있고, 화면이 쓰는 칸은 그 메뉴에 있는 칸이다', () => {
  for (const [key, view] of Object.entries(VIEWS)) {
    const r: Register = REGISTERS[key as RegisterKey];
    const has = r.fields.map((f) => f.key);
    const used = [...('show' in view ? view.show ?? [] : []), ...('by' in view && view.by ? [view.by] : []), ...('lines' in view ? view.lines : []), ...('call' in view && view.call ? [view.call] : []), ...('amount' in view ? [view.amount] : []), ...('spent' in view && view.spent ? [view.spent] : []), ...('start' in view && view.start ? [view.start] : [])];
    for (const f of used) expect(has, `${key}.${f}`).toContain(f);
    if (view.kind === 'board' && view.by) expect(r.fields.find((f) => f.key === view.by)?.options, key).toEqual(view.columns);
    if (view.kind === 'board' && !view.by) expect(r.kind, key).toBe('task');
    if (view.kind === 'bars') expect(r.due, key).toBeTruthy();
  }
});
describe('메뉴별 화면의 계산', () => {
  it('기한까지 남은 날', () => { expect([dday('2030-05-18', TODAY), dday(TODAY, TODAY), dday('2030-05-10', TODAY)]).toEqual(['D-3', '오늘', '5일 지남']); });
  it('기간 막대는 끝나는 날이 가까운 것부터 놓고 화면 밖으로 이어지는 것을 안다', () => {
    const bars = periodBars([rec({ title: '긴것', due_on: '2035-01-01', data: { start_on: '2030-03-01' } }), rec({ title: '짧은것', due_on: '2030-06-01', data: { start_on: '2020-01-01' } }), rec({ title: '끝난것', status: '종료' })], 'start_on', TODAY);
    expect(bars.map((b) => [b.record.title, b.before, b.after])).toEqual([['짧은것', true, false], ['긴것', false, true]]);
    for (const b of bars) expect(b.left + b.width).toBeLessThanOrEqual(100.0001);
  });
  it('달력은 일요일부터 시작하고 7칸씩 찬다', () => {
    const cells = monthCells('2030-05'); // 5월 1일은 수요일
    expect(cells.indexOf('2030-05-01')).toBe(3);
    expect(cells.length % 7).toBe(0);
    expect(cells.filter(Boolean)).toHaveLength(31);
  });
  it('빠진 날은 처음 적은 날부터 어제까지 평일만 센다', () => {
    const list = [done('2030-05-07'), done('2030-05-09'), done('2030-05-13')];
    expect(missedDays(list, '2030-05', TODAY, new Set(['2030-05-10']))).toEqual(['2030-05-08', '2030-05-14']);
    expect(missedDays([], '2030-05', TODAY, new Set())).toEqual([]);
  });
  it('주는 월요일부터 금요일까지이고 주말 기록도 잃지 않는다', () => {
    expect(mondayOf('2030-05-19')).toBe('2030-05-13');
    const list = [done('2030-05-13'), rec({ due_on: '2030-05-14' }), rec({ due_on: '2030-05-18' })];
    expect(weekOf(list, TODAY).days.map((d) => [d.day.slice(8), d.records.length])).toEqual([['13', 1], ['14', 1], ['15', 0], ['16', 0], ['17', 0], ['18', 1]]);
    expect(weekRows(list)).toEqual([{ from: '2030-05-13', to: '2030-05-17', total: 3, done: 1 }]);
  });
  it('같은 대상의 지난번과 다음 기한을 잇는다', () => {
    const [a, b] = clocks([done('2030-04-15', { title: '필터', menu: 'filters' }), rec({ title: '필터', menu: 'filters', due_on: '2030-06-14' }), rec({ title: '활성탄', menu: 'filters', due_on: '2030-05-20' })], TODAY);
    expect(a.title).toBe('활성탄');
    expect([b.last?.done_on, b.open?.due_on, b.percent]).toEqual(['2030-04-15', '2030-06-14', 50]);
  });
  it('받을 돈은 늦은 것, 7일 안, 그 뒤로 나눈다', () => {
    const sale = (due_on: string, amount: number, type = '매출') => rec({ menu: 'sales', due_on, data: { type, amount } });
    const t = tradeOf([sale('2030-05-01', 100), sale('2030-05-21', 20), sale('2030-05-22', 3), sale('2030-05-20', 7, '매입'), done('2030-05-01', { data: { type: '매출', amount: 999 } })], TODAY);
    expect([t.late, t.week, t.later, t.receive.length, t.pay.length]).toEqual([100, 20, 3, 3, 1]);
  });
  it('단계판은 고르지 않은 기록도 빠뜨리지 않는다', () => {
    const list = [rec({ data: { outcome: '입고' } }), rec({ data: {} })];
    expect(boardColumns(list, 'outcome', ['상담 중', '입고'], '새 문의').map((c) => [c.name, c.records.length])).toEqual([['새 문의', 1], ['상담 중', 0], ['입고', 1]]);
    expect(boardColumns(list, 'outcome', ['입고']).map((c) => c.name)).toEqual(['정하지 않음', '입고']);
    expect(boardColumns([rec({})]).map((c) => c.name)).toEqual(['예정', '진행 중', '완료']);
  });
  it('위험요인은 작업별로 모으고 높음이 많은 작업이 먼저다', () => {
    const g = riskGroups([rec({ title: '세척', data: { level: '낮음' } }), rec({ title: '용접', data: { level: '낮음' } }), rec({ title: '용접', data: { level: '높음' } })]);
    expect(g.map((x) => [x.title, x.high, x.records[0].data.level])).toEqual([['용접', 1, '높음'], ['세척', 0, '낮음']]);
  });
});
describe('직원명부 순서', () => {
  const p = (name: string, department: string, position: string, hired_on = '2020-01-01') => ({ name, department, position, hired_on });
  it('부서 이름이 조금 달라도 같은 부서로 보고, 비었으면 직위로 알아본다', () => {
    expect([p('가', '판금', '과장'), p('나', '', '대표이사'), p('다', '', '전무'), p('라', '', '사원'), p('마', '세차', '사원')].map((e) => departmentOf(e, DEFAULT_ORDER))).toEqual(['판금부', '대표', '임원', '부서 없음', '세차']);
  });
  it('부서마다 직급이 높은 순서, 같으면 먼저 입사한 순서다', () => {
    const staff = [p('가', '도장부', '사원'), p('나', '도장부', '과장', '2022-01-01'), p('다', '도장부', '과장', '2021-01-01'), p('라', '도장부', '')];
    const groups = groupStaff(staff, DEFAULT_ORDER);
    expect(groups.find((g) => g.name === '도장부')!.people.map((e) => e.name)).toEqual(['다', '나', '가', '라']);
    expect(groups.reduce((n, g) => n + g.people.length, 0)).toBe(staff.length);
    expect([...staff].sort(byRank({ ...DEFAULT_ORDER, ranks: ['사원', '과장'] }))[0].name).toBe('가');
  });
  it('저장한 순서가 비었거나 이상하면 처음 순서를 쓴다', () => {
    expect(readStaffOrder(null)).toEqual(DEFAULT_ORDER);
    expect(readStaffOrder({ departments: [' 가 ', '가', ''], ranks: 3 })).toEqual({ departments: ['가'], ranks: DEFAULT_ORDER.ranks });
  });
  it('근속과 다가오는 입사일', () => {
    expect([tenure('2029-05-16', TODAY), tenure('2028-05-15', TODAY), tenure('2028-02-01', TODAY), tenure('2030-05-01', TODAY)]).toEqual(['11개월', '2년', '2년 3개월', '1개월 미만']);
    expect(anniversaries([p('가', '', '', '2020-05-20'), p('나', '', '', '2030-05-20'), p('다', '', '', '2020-02-29')], TODAY, 30).map((a) => [a.person.name, a.day, a.years])).toEqual([['가', '2030-05-20', 10]]);
  });
});
