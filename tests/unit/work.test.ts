import { describe, expect, it } from 'vitest';
import { allMenuItems, findScreen, isFolder, menuGroups, registersOf, visibleNodes, type MenuNode } from '@/config/menu';
import { REGISTERS, type Register } from '@/config/registers';
import { describeChange } from '@/lib/audit';
import { deptOf, monthRate, pickItems } from '@/lib/office';
import { buildBoard, itemHref, type Task } from '@/lib/tasks';
import { canRepeat, carryOver, checkFinish, hasCardNo, inPeriod, inState, matchesText, needsAction, QUICK_MENUS, workItems, workState, type WorkRecord } from '@/lib/work';

const TODAY = '2030-05-15';
const rec = (r: Partial<WorkRecord>): WorkRecord => ({
  id: r.title ?? 'x', menu: 'patrol', title: '가상', status: '예정', risk: '보통', due_on: TODAY, owner_id: null, equipment_id: null, source_id: null, data: {}, note: '', paper: '필요 없음', paper_place: '',
  done_on: null, evidence: null, evidence_note: '', created_at: '2030-05-01T00:00:00Z', updated_at: '2030-05-01T00:00:00Z', ...r,
});
const task = (t: Partial<Task>): Task => ({ id: t.title!, source_key: null, employee_id: null, title: '가상', start_on: TODAY, due_on: TODAY, status: 'open', done_on: null, note: '', link: null, reply: null, risk: '보통', kind: 'task', at_time: null, ...t });

describe('메뉴', () => {
  it('대분류는 여섯 개이고 모든 관리대장이 메뉴 한 곳에 있다', () => {
    expect(menuGroups.map((g) => g.label)).toEqual(['법인·법무관리', '인사·노무관리', '재무·회계관리', '자동차정비사업', '거래처·고객관리', '총무·홍보관리']);
    const placed = menuGroups.flatMap((g) => registersOf(g.id));
    expect([...placed].sort()).toEqual(Object.keys(REGISTERS).sort());
  });
  it('개편 전 주소가 모두 남아 있다', () => {
    const hrefs = allMenuItems.map((m) => m.href);
    for (const href of ['/', '/tasks', '/documents', '/hr/leave', '/hr/employees', '/safety/accidents', '/training', '/training/plan', '/training/sessions', '/training/settings', '/corp/profile', '/corp/papers', '/business/sites', '/corp/bank-accounts', '/corp/brand', '/settings/users', '/settings/audit']) expect(hrefs).toContain(href);
  });
  it('주소로 메뉴와 큰 메뉴를 찾는다', () => {
    expect(findScreen('/training/sessions')?.id).toBe('training-sessions');
    expect(findScreen('/hr/leave/balance')?.group?.id).toBe('hr');
    expect(findScreen('/work/tbm')?.trail.map((t) => t.label)).toEqual(['안전보건관리', '안전점검']);
    expect(findScreen('/work/near-miss')?.menu.label).toBe('재해관리·아차사고·재발방지');
  });
  it('직원에게는 관리자 메뉴가 보이지 않는다', () => {
    const labels = (nodes: MenuNode[]): string[] => nodes.flatMap((n) => (isFolder(n) ? labels(n.nodes) : [n.label]));
    expect(menuGroups.flatMap((g) => labels(visibleNodes(g.nodes, 'staff')))).toEqual(['법인정보·사업장', '직원명부·인사정보', '근태·연차·휴가']);
  });
});
it('관리대장의 목록 칸은 있는 칸이고, 업무에는 모두 기한이 있다', () => {
  for (const [key, r] of Object.entries(REGISTERS) as [string, Register][]) {
    expect(new Set(r.fields.map((f) => f.key)).size, key).toBe(r.fields.length);
    if (r.column) expect(r.fields.map((f) => f.key), key).toContain(r.column);
    if (r.hazard) expect(r.fields.map((f) => f.key), key).toContain(r.hazard);
    if (r.kind === 'task') expect(r.due, key).toBeTruthy();
  }
  expect(QUICK_MENUS).toContain('patrol');
  for (const key of ['sales', 'health-checks', 'maintenance', 'equipment']) expect(QUICK_MENUS).not.toContain(key);
});
it('상태와 조건으로 고른 목록이 맞다', () => {
  const list = [rec({ title: 'a', due_on: '2030-05-14' }), rec({ title: 'b', due_on: '2030-05-17' }), rec({ title: 'c', due_on: '2030-08-01' }), rec({ title: 'd', status: '완료', done_on: '2030-04-30', evidence: '직접 확인' }),
    rec({ title: 'e', data: { result: '조치 필요' }, paper: '받을 예정' })];
  expect(list.map((r) => workState(r, TODAY))).toEqual(['기한 지남', '임박 D-2', '예정', '완료', '오늘 마감']);
  const pick = (s: Parameters<typeof inState>[1]) => list.filter((r) => inState(r, s, TODAY, list)).map((r) => r.title).join('');
  expect([pick('open'), pick('overdue'), pick('soon'), pick('done'), pick('paper'), pick('action')]).toEqual(['abce', 'a', 'be', 'd', 'e', 'e']);
  expect(needsAction(list[4], [...list, rec({ menu: 'risk-actions', source_id: 'e' })])).toBe(false);
  expect([inPeriod('2030-04-30', 'last', TODAY), inPeriod('2029-12-31', 'prev', TODAY), inPeriod('2030-04-30', 'month', TODAY)]).toEqual([true, true, false]);
  expect(matchesText(rec({ title: '리프트 점검', data: { hazard: '유압 누유' } }), '누유 리프트')).toBe(true);
});
it('관리대장의 기한이 할 일에 나오고 그 기록으로 바로 간다', () => {
  const board = buildBoard([task({ title: '끝낸 일', status: 'done', done_on: '2030-05-02' })], [], TODAY, [], workItems([
    rec({ title: 'late', due_on: '2030-05-14' }), rec({ title: 'hold', status: '보류' }), rec({ title: 'done', status: '완료', done_on: TODAY, evidence: '직접 확인' }), rec({ title: 'none', due_on: null }), rec({ title: 'near' }),
  ]));
  expect(board.overdue.map((i) => i.title)).toEqual(['late']);
  expect(pickItems(board, 'today', TODAY).map((i) => i.title)).toEqual(['near']);
  expect(pickItems(board, 'urgent', TODAY).map((i) => i.title)).toEqual(['late', 'near']);
  expect(itemHref(board.overdue[0])).toBe('/work/patrol?id=late');
  expect(deptOf(board.overdue[0])).toBe('repair');
  expect(monthRate(board, [rec({ status: '완료', done_on: TODAY, evidence: '직접 확인' })], TODAY)).toEqual({ done: 2, total: 4, percent: 50 });
  expect(monthRate(board, [], TODAY, 'hr')).toEqual({ done: 0, total: 0, percent: null });
});
it('확인한 근거가 있어야 완료할 수 있다', () => {
  const v = { done_on: TODAY, evidence: '직접 확인', evidence_note: '눈으로 봄', place: '', files: 0 };
  expect(checkFinish(v, TODAY)).toBeUndefined();
  expect(checkFinish({ ...v, evidence_note: '' }, TODAY)).toMatch('확인했는지');
  expect(checkFinish({ ...v, evidence: '첨부 파일' }, TODAY)).toMatch('첨부한 파일이 없습니다');
  expect(checkFinish({ ...v, evidence: '종이 서류' }, TODAY)).toMatch('보관');
  expect(checkFinish({ ...v, done_on: '2030-05-16' }, TODAY)).toMatch('오늘보다');
});
it('다음 차례에는 되풀이되는 칸만 넘긴다', () => {
  expect(carryOver(REGISTERS.patrol, { result: '조치 필요', hazard: '미끄러움' })).toEqual({ hazard: '미끄러움' });
  expect([canRepeat(REGISTERS.patrol), canRepeat(REGISTERS.sales), canRepeat(REGISTERS.equipment)]).toEqual([true, false, false]);
});
it('카드번호 전체는 걸러내고 끝 네 자리는 받는다', () => {
  expect([hasCardNo('1234-5678-9012-3456'), hasCardNo('3456'), hasCardNo('02-1234-5678')]).toEqual([true, false, false]);
});
it('변경 기록에는 바뀐 칸만 이름으로 나온다', () => {
  const before = { id: '1', menu: 'patrol', title: '가상', data: { result: '이상 없음' } };
  expect(describeChange(before, { ...before, data: { result: '조치 필요', hazard: '누유' } })).toEqual(['점검 결과: 이상 없음 → 조치 필요', '발견한 위험요인: 없음 → 누유']);
});
