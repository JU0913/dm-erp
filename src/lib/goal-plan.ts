// 안전보건활동 목표/세부추진계획([별지 3]). 분기마다 계획과 실적을 견준다.
import { GOAL_PLAN, PLAN_AIM } from '@/config/safety';
import { TRAINING_START, type Course, type Session } from '@/lib/training';
import { checkOf, dayOf, isClosed, ofMenu, type WorkRecord } from '@/lib/work';

export const MARKS = ['', '함', '못 함'] as const;
export type Mark = (typeof MARKS)[number];
export type PlanRow = { key: string; title: string; plan: boolean[]; /** 손으로 적은 실적. 비어 있으면 기록에서 센다. */ actual: Mark[]; metric: string; owner: string; /** 만원 */ budget: number | null; remark: string };
export type GoalPlan = { aim: string; rows: PlanRow[] };
export const QUARTERS = [0, 1, 2, 3] as const;

export const templatePlan = (): GoalPlan => ({ aim: PLAN_AIM, rows: GOAL_PLAN.map((i) => ({ key: i.key, title: i.title, plan: [...i.plan].map((c) => c === '1'), actual: ['', '', '', ''], metric: i.metric, owner: i.owner, budget: null, remark: '' })) });
const cut = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);
export function readPlan(raw: unknown): GoalPlan | null {
  const v = (raw ?? {}) as { aim?: unknown; rows?: unknown };
  const seen = new Set<string>();
  const rows = (Array.isArray(v.rows) ? v.rows : []).flatMap((r): PlanRow[] => {
    const [key, title] = [cut(r?.key, 40), cut(r?.title, 80)];
    if (!title || seen.has(key) || !(GOAL_PLAN.some((i) => i.key === key) || /^own-[a-z0-9-]{1,30}$/.test(key))) return [];
    seen.add(key);
    const budget = r.budget === null || r.budget === undefined || r.budget === '' ? NaN : Number(r.budget);
    return [{ key, title, plan: QUARTERS.map((q) => r.plan?.[q] === true), actual: QUARTERS.map((q) => MARKS.find((m) => m === r.actual?.[q]) ?? ''), metric: cut(r.metric, 80), owner: cut(r.owner, 40), budget: Number.isFinite(budget) ? Math.max(0, Math.min(1_000_000, Math.round(budget))) : null, remark: cut(r.remark, 300) }];
  }).slice(0, 60);
  return rows.length ? { aim: cut(v.aim, 200), rows } : null;
}

export type Source = { label: string; href: string; /** 분기마다 마친 횟수. null이면 볼 권한이 없다. */ counts: number[] | null };
type Training = { courses: Pick<Course, 'id' | 'code'>[]; sessions: Pick<Session, 'course_id' | 'status' | 'held_on'>[] };
/** ERP에 적은 기록에서 실적을 센다. 셀 곳이 없는 항목은 손으로 적는다. */
export function planSources(records: WorkRecord[], training: Training, year: number, health: boolean): Record<string, Source> {
  const count = (days: string[]) => QUARTERS.map((q) => days.filter((d) => d.startsWith(`${year}-`) && Math.floor((Number(d.slice(5, 7)) - 1) / 3) === q).length);
  const done = (menu: Parameters<typeof ofMenu>[1], pick: (r: WorkRecord) => boolean = () => true) => ofMenu(records, menu).filter((r) => isClosed(r) && pick(r)).map(dayOf);
  const course = (code: string): Source => { const id = training.courses.find((c) => c.code === code)?.id; return { label: '교육 기록', href: '/training/sessions', counts: count(training.sessions.filter((s) => s.course_id === id && s.status === 'done').map((s) => s.held_on)) }; };
  const checkup = (check: string): Source => ({ label: '건강진단', href: '/work/health-checks', counts: health ? count(done('health-checks', (r) => checkOf(r) === check)) : null });
  const from = (label: string, href: string, days: string[]): Source => ({ label, href, counts: count(days) });
  return {
    'risk-regular': from('평가회의', '/work/risk-meetings', done('risk-meetings')),
    'risk-high': from('개선대책', '/work/risk-actions', done('risk-actions')),
    opinions: from('의견청취·아차사고', '/work/opinions', [...done('opinions'), ...ofMenu(records, 'near-miss').map((r) => String(r.data.on ?? ''))]),
    'edu-hire': course('hire'), 'edu-regular': course('safety'), 'edu-supervisor': course('supervisor'), 'edu-special': course('special'),
    inspection: from('장비검사', '/work/inspections', done('inspections')),
    fire: from('소방·전기관리', '/work/fire-electric', done('fire-electric', (r) => checkOf(r) === 'fire')),
    'health-general': checkup('general'), 'health-special': checkup('special'), 'health-placement': checkup('placement'),
    drill: from('비상대응·훈련', '/work/emergency', done('emergency')),
    tbm: from('TBM', '/work/tbm', done('tbm')),
    corrective: from('이행점검', '/work/safety-review', done('safety-review')),
  };
}
export type Cell = { planned: boolean; /** 손으로 적은 것이 먼저고, 없으면 기록에서 센다 */ mark: Mark; count: number; late: boolean };
export function planCells(row: PlanRow, source: Source | undefined, year: number, today: string): Cell[] {
  // ERP에 기록을 쌓기 전 해와 볼 권한이 없는 항목은 실적이 없다고 단정하지 않는다.
  const known = `${year}-12-31` >= TRAINING_START && source?.counts !== null;
  return QUARTERS.map((q) => {
    const count = source?.counts?.[q] ?? 0;
    const mark = row.actual[q] || (count ? '함' : '');
    const end = `${year}-${['03-31', '06-30', '09-30', '12-31'][q]}`;
    return { planned: row.plan[q], mark, count, late: known && row.plan[q] && !mark && end < today };
  });
}
export const isOff = (row: PlanRow) => row.remark.startsWith('해당 없음');
/** 계획한 분기 가운데 한 분기. 계획 표시가 없으면 계산하지 않는다. */
export function planRate(row: PlanRow, cells: Cell[]): number | null {
  const planned = cells.filter((c) => c.planned);
  return isOff(row) || !planned.length ? null : Math.round((planned.filter((c) => c.mark === '함').length / planned.length) * 100);
}
