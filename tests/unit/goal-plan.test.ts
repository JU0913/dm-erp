import { describe, expect, it } from 'vitest';
import { planCells, planRate, planSources, readPlan, templatePlan, type PlanRow } from '@/lib/goal-plan';
import { planFromHwpx } from '@/lib/hwpx';
import type { WorkRecord } from '@/lib/work';

const row = (r: Partial<PlanRow>): PlanRow => ({ key: 'drill', title: '비상조치훈련', plan: [true, true, false, false], actual: ['', '', '', ''], metric: '', owner: '', budget: null, remark: '', ...r });
const rec = (menu: WorkRecord['menu'], day: string, status: WorkRecord['status'] = '완료'): WorkRecord => ({
  id: `${menu}${day}`, menu, title: '가상', status, risk: '보통', due_on: day, owner_id: null, equipment_id: null, source_id: null, data: {}, note: '', paper: '필요 없음', paper_place: '',
  done_on: status === '완료' ? day : null, evidence: null, evidence_note: '', created_at: '2030-01-01T00:00:00Z', updated_at: '2030-01-01T00:00:00Z',
});
describe('세부추진계획', () => {
  it('처음 채운 계획은 23개이고 저장해도 그대로다', () => { const t = templatePlan(); expect(t.rows).toHaveLength(23); expect(readPlan(t)).toEqual(t); });
  it('모르는 항목과 겹친 항목을 버리고 숫자를 다듬는다', () => {
    const p = readPlan({ aim: '목표', rows: [{ key: 'tbm', title: 'TBM', budget: '12.4', plan: [true] }, { key: 'tbm', title: '또' }, { key: 'x', title: 'x' }, { key: 'own-a', title: '새것', budget: '', actual: ['함', '나쁜 값'] }] })!;
    expect(p.rows.map((r) => [r.key, r.budget, r.plan, r.actual])).toEqual([['tbm', 12, [true, false, false, false], ['', '', '', '']], ['own-a', null, [false, false, false, false], ['함', '', '', '']]]);
    expect(readPlan({ rows: [] })).toBeNull();
  });
  it('마친 기록만 그해의 분기에 센다', () => {
    const s = planSources([rec('emergency', '2030-03-31'), rec('emergency', '2030-04-01'), rec('emergency', '2030-05-01', '예정'), rec('emergency', '2029-05-01')], { courses: [{ id: 'c', code: 'safety' }], sessions: [{ course_id: 'c', status: 'done', held_on: '2030-10-02' }, { course_id: 'c', status: 'planned', held_on: '2030-01-02' }] }, 2030, false);
    expect([s.drill.counts, s['edu-regular'].counts, s['health-general'].counts]).toEqual([[1, 1, 0, 0], [0, 0, 0, 1], null]);
  });
  it('계획한 분기 가운데 한 분기로 달성율을 내고, 손으로 적은 것이 먼저다', () => {
    const source = { label: '', href: '', counts: [1, 0, 0, 0] };
    const cells = planCells(row({}), source, 2030, '2030-07-01');
    expect([planRate(row({}), cells), cells.map((c) => c.late)]).toEqual([50, [false, true, false, false]]);
    const no = row({ actual: ['못 함', '함', '', ''] });
    expect(planCells(no, source, 2030, '2030-07-01').map((c) => c.mark)).toEqual(['못 함', '함', '', '']);
    expect([planRate(row({ remark: '해당 없음(가상)' }), cells), planRate(row({ plan: [false, false, false, false] }), planCells(row({ plan: [false, false, false, false] }), source, 2030, '2030-07-01'))]).toEqual([null, null]);
  });
});

/** 압축하지 않은 ZIP. 시험에 쓸 한글 파일을 만든다. */
function zip(name: string, text: string): Uint8Array {
  const [n, d] = [Buffer.from(name), Buffer.from(text)];
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt32LE(d.length, 18); local.writeUInt32LE(d.length, 22); local.writeUInt16LE(n.length, 26);
  const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt32LE(d.length, 20); dir.writeUInt32LE(d.length, 24); dir.writeUInt16LE(n.length, 28);
  const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 8); end.writeUInt16LE(1, 10); end.writeUInt32LE(dir.length + n.length, 12); end.writeUInt32LE(local.length + n.length + d.length, 16);
  return new Uint8Array(Buffer.concat([local, n, d, dir, n, end]));
}
const tc = (r: number, c: number, ...p: string[]) => `<hp:tc name=""><hp:subList>${p.map((t) => `<hp:p id="0"><hp:run><hp:t>${t}</hp:t></hp:run></hp:p>`).join('')}</hp:subList><hp:cellAddr colAddr="${c}" rowAddr="${r}"/></hp:tc>`;
describe('한글 파일 읽기', () => {
  const xml = [
    tc(0, 0, '안전보건활동 목표/세부추진계획'), tc(3, 0, '전사목표'), tc(3, 1, '목표/세부추진계획'), tc(3, 2, '추진일정'), tc(3, 7, '성과지표'), tc(3, 8, '담당부서'), tc(3, 9, '예산', '(만원)'), tc(3, 10, '달성율', '(%)'), tc(3, 11, '실적', '부진사유'),
    ...['1분기', '2분기', '3분기', '4분기'].map((t, i) => tc(4, 3 + i, t)),
    tc(5, 0, '산재사고 Zero', 'or', '근로손실일수', 'Zero'), tc(5, 1, 'TBM 실시'), tc(5, 2, '계획'), tc(5, 3, '○'), tc(5, 6, '○'), tc(5, 7, '단위 작업별'), tc(5, 8, '전부서'), tc(5, 9, '1,200'), tc(5, 11, 'A &amp; B'), tc(6, 2, '실적'), tc(6, 3, '○'),
    tc(7, 1, '가상 항목'), tc(7, 2, '계획'), tc(7, 11, '-'), tc(8, 2, '실적'),
  ].join('');
  it('별지 3 표에서 계획, 실적, 예산, 사유를 읽는다', () => {
    const plan = planFromHwpx(zip('Contents/section0.xml', xml))!;
    expect(plan.aim).toBe('산재사고 Zero 또는 근로손실일수 Zero');
    expect(plan.rows[0]).toEqual({ key: 'tbm', title: 'TBM 실시', plan: [true, false, false, true], actual: ['함', '', '', ''], metric: '단위 작업별', owner: '전부서', budget: 1200, remark: 'A & B' });
    expect(plan.rows[1]).toMatchObject({ key: 'own-f1', title: '가상 항목', remark: '' });
  });
  it('다른 파일은 받지 않는다', () => {
    expect([planFromHwpx(new Uint8Array([1, 2, 3])), planFromHwpx(zip('Contents/section0.xml', '<x/>')), planFromHwpx(zip('다른것', xml))]).toEqual([null, null, null]);
  });
});
