// 안전보건 방침·목표·조직도와 위험성평가 단계의 계산.
import { DUTY_DRAFT, DUTY_LEVELS, GOAL_METRICS, metricOf, type Duty, type DutyLevel, type GoalMetric, type MetricKey } from '@/config/safety';
import { readRoster, rosterSummary } from '@/lib/checkup';
import type { CheckRow } from '@/lib/checks';
import { departmentOf, type StaffOrder } from '@/lib/staff';
import type { Person } from '@/lib/training';
import { dayOf, isClosed, needsAction, ofMenu, sum, type WorkRecord } from '@/lib/work';

const cut = (v: unknown, n: number) => String(v ?? '').trim().slice(0, n);

export type Policy = { lead: string; items: { title: string; body: string }[] };
export function readPolicy(raw: unknown): Policy | null {
  const v = (raw ?? {}) as { lead?: unknown; items?: unknown };
  const items = (Array.isArray(v.items) ? v.items : []).map((i) => ({ title: cut(i?.title, 60), body: cut(i?.body, 300) })).filter((i) => i.title || i.body).slice(0, 15);
  return items.length ? { lead: cut(v.lead, 600), items } : null;
}
/** 바뀐 곳만 고르기. index가 -1이면 머리글이다. */
export function policyChanges(before: Policy, after: Policy): { index: number; before: string; after: string }[] {
  const line = (i?: { title: string; body: string }) => (i ? [i.title, i.body].filter(Boolean).join(': ') : '');
  const rows = Array.from({ length: Math.max(before.items.length, after.items.length) }, (_, index) => ({ index, before: line(before.items[index]), after: line(after.items[index]) }));
  return [{ index: -1, before: before.lead, after: after.lead }, ...rows].filter((r) => r.before !== r.after);
}

export type Goal = { key: string; title: string; target: number; owner: string; /** 숫자로 셀 수 없는 목표의 내용 */ text: string; done: boolean };
export function readGoals(raw: unknown): Goal[] {
  const list = (raw as { items?: unknown } | null)?.items;
  const seen = new Set<string>();
  return (Array.isArray(list) ? list : []).flatMap((g): Goal[] => {
    const key = cut(g?.key, 40);
    const metric = metricOf(key);
    const own = /^own-[a-z0-9-]{1,30}$/.test(key);
    if ((!metric && !own) || seen.has(key)) return [];
    seen.add(key);
    const title = cut(g.title, 60) || metric?.label || '';
    const target = Math.max(0, Math.min(metric?.unit === '%' ? 100 : 10_000, Math.round(Number(g.target)) || 0));
    return title ? [{ key, title, target, owner: cut(g.owner, 40), text: cut(g.text, 200), done: g.done === true }] : [];
  }).slice(0, 30);
}
/** 지금 값. value가 null이면 셀 자료가 없다. */
export type Reading = { value: number | null; note: string };
export type GoalInput = { records: WorkRecord[]; year: number; today: string; accidents: number; training: { done: number; total: number }; /** 지정받지 않았으면 null */ health: boolean; checks: CheckRow[] };
const rate = (done: number, total: number, unit: string): Reading => ({ value: total ? Math.floor((done / total) * 100) : null, note: total ? `${done} / ${total}${unit}` : '적은 자료가 없습니다' });
export function readings({ records, year, today, accidents, training, health, checks }: GoalInput): Record<MetricKey, Reading> {
  const end = `${year}-12-31` < today ? `${year}-12-31` : today;
  const mine = (menu: Parameters<typeof ofMenu>[1]) => ofMenu(records, menu).filter((r) => (r.due_on ?? dayOf(r)).startsWith(String(year)));
  const dueSoFar = (menu: Parameters<typeof ofMenu>[1]) => { const list = mine(menu).filter((r) => (r.due_on ?? dayOf(r)) <= end); return rate(list.filter(isClosed).length, list.length, menu === 'tbm' ? '일' : '번'); };
  const actions = mine('risk-actions');
  const rosters = mine('health-checks').map((r) => rosterSummary(readRoster(r.data.roster)));
  const budget = ofMenu(records, 'safety-budget').filter((r) => String(r.data.year ?? '').includes(String(year)));
  const [planned, spent] = [sum(budget, 'budget'), sum(budget, 'spent')];
  const known = checks.filter((r) => !r.hidden && (r.last || r.open));
  const late = known.filter((r) => r.next && r.next < today).length;
  const count = (menu: Parameters<typeof ofMenu>[1], unit: string): Reading => { const n = ofMenu(records, menu).filter((r) => dayOf(r).startsWith(String(year)) && (menu === 'near-miss' || isClosed(r))).length; return { value: n, note: `올해 ${n}${unit}` }; };
  return {
    accident: { value: accidents, note: `올해 ${accidents}건` },
    actions: rate(actions.filter(isClosed).length, actions.length, '건'),
    training: rate(training.done, training.total, '명'),
    tbm: dueSoFar('tbm'), patrol: dueSoFar('patrol'),
    health: health ? rate(rosters.reduce((n, r) => n + r.done, 0), rosters.reduce((n, r) => n + r.total, 0), '명') : { value: null, note: '볼 수 있게 지정이 필요합니다' },
    checks: { value: known.length ? Math.floor(((known.length - late) / known.length) * 100) : null, note: known.length ? (late ? `기한 지난 검사 ${late}건` : `${known.length}건 모두 기한 안`) : '적은 검사가 없습니다' },
    opinions: count('opinions', '번'), near: count('near-miss', '건'),
    budget: { value: planned ? Math.floor((spent / planned) * 100) : null, note: planned ? `${Math.round(spent / 10_000).toLocaleString('ko-KR')}만원 / ${Math.round(planned / 10_000).toLocaleString('ko-KR')}만원` : '적은 예산이 없습니다' },
  };
}
export type GoalState = { percent: number; met: boolean; label: '달성' | '진행 중' | '넘음' | '자료 없음' | '시작 전' };
/** started: 그 해가 시작했는지. */
export function goalState(goal: Goal, reading: Reading | undefined, started: boolean): GoalState {
  const metric = metricOf(goal.key);
  if (!metric) return { percent: goal.done ? 100 : 0, met: goal.done, label: goal.done ? '달성' : '진행 중' };
  if (!started) return { percent: 0, met: false, label: '시작 전' };
  const value = reading?.value;
  if (value === null || value === undefined) return { percent: 0, met: false, label: '자료 없음' };
  if (metric.way === 'most') return value <= goal.target ? { percent: 100, met: true, label: '달성' } : { percent: 100, met: false, label: '넘음' };
  const percent = goal.target ? Math.min(100, Math.floor((value / goal.target) * 100)) : 100;
  return { percent, met: percent >= 100, label: percent >= 100 ? '달성' : '진행 중' };
}
export type Suggestion = GoalMetric & { basis: string; picked: boolean };
/** 지금까지 적은 자료로 다음 목표를 채운다. 자료가 없는 항목은 고르지 않은 채로 둔다. */
export const suggestGoals = (now: Record<MetricKey, Reading>): Suggestion[] => GOAL_METRICS.map((m) => ({ ...m, basis: now[m.key].note, picked: now[m.key].value !== null && (m.way === 'most' || m.unit === '%' || now[m.key].value! > 0) }));

export type OrgDoc = { officer: string; /** 부서마다 관리감독자. 비어 있으면 교육 대상·기준에서 지정한 사람을 쓴다. */ supervisors: { department: string; id: string; duty: string }[]; duties: Duty[] };
const level = (v: unknown): DutyLevel => DUTY_LEVELS.find((l) => l === v) ?? '-';
export function readOrg(raw: unknown): OrgDoc {
  const v = (raw ?? {}) as Partial<Record<keyof OrgDoc, unknown>>;
  const id = (x: unknown) => (/^[0-9a-f-]{36}$/.test(String(x)) ? String(x) : '');
  const duties = (Array.isArray(v.duties) ? v.duties : []).map((d): Duty => ({ task: cut(d?.task, 60), ceo: level(d?.ceo), officer: level(d?.officer), supervisor: level(d?.supervisor), staff: level(d?.staff), when: cut(d?.when, 60) })).filter((d) => d.task).slice(0, 30);
  return { officer: id(v.officer), supervisors: (Array.isArray(v.supervisors) ? v.supervisors : []).map((s) => ({ department: cut(s?.department, 50), id: id(s?.id), duty: cut(s?.duty, 100) })).filter((s) => s.department).slice(0, 40), duties: duties.length ? duties : DUTY_DRAFT };
}
export type OrgTeam = { department: string; head: Person | null; duty: string; members: Person[] };
/** 조직도. 이름은 늘 지금 직원명부에서 가져온다. */
export function orgChart(doc: OrgDoc, people: Person[], order: StaffOrder, today: string): { ceo: Person | null; officer: Person | null; teams: OrgTeam[] } {
  const working = people.filter((p) => p.hired_on <= today && (!p.left_on || p.left_on >= today));
  const ceo = working.find((p) => /^대표/.test(p.position)) ?? working.find((p) => departmentOf(p, order) === '대표') ?? null;
  const officer = working.find((p) => p.id === doc.officer) ?? null;
  const rest = working.filter((p) => p !== ceo);
  const names = [...new Set([...order.departments, ...rest.map((p) => departmentOf(p, order))])];
  return {
    ceo, officer,
    teams: names.flatMap((department): OrgTeam[] => {
      const staff = rest.filter((p) => departmentOf(p, order) === department);
      if (!staff.length) return [];
      const set = doc.supervisors.find((s) => s.department === department);
      const head = working.find((p) => p.id === set?.id) ?? staff.find((p) => p.target?.supervisor_on) ?? null;
      return [{ department, head, duty: set?.duty ?? '', members: staff.filter((p) => p !== head && p !== officer) }];
    }),
  };
}

/** 등록한 해부터 끝난(끝낼) 해까지 이어진 것으로 본다. 12월에 찾아 1월까지 고칠 위험을 올해에서 빠뜨리지 않는다. */
const spans = (r: WorkRecord, year: number) => { const last = Number((r.done_on ?? r.due_on ?? r.created_at).slice(0, 4)); return last === year || (Number(r.created_at.slice(0, 4)) <= year && year < last); };
export type Step = { key: string; label: string; href: string; items: { label: string; state: 'done' | 'now' | 'todo'; note?: string; href: string }[] };
/** 위험성평가 다섯 단계. 그해에 적은 기록으로 어디까지 했는지 본다. */
export function riskSteps(all: WorkRecord[], year: number): Step[] {
  const of = (menu: Parameters<typeof ofMenu>[1]) => ofMenu(all, menu).filter((r) => dayOf(r).startsWith(String(year)) || Boolean(r.due_on?.startsWith(String(year))) || ((menu === 'risk-assessments' || menu === 'risk-actions') && spans(r, year)));
  const rules = ofMenu(all, 'risk-rules').filter((r) => !isClosed(r));
  const [training, meetings, hazards, actions, shares, patrols, near, opinions] = (['risk-training', 'risk-meetings', 'risk-assessments', 'risk-actions', 'risk-share', 'patrol', 'near-miss', 'opinions'] as const).map(of);
  const closed = (list: WorkRecord[]) => list.filter(isClosed);
  const path = (key: string) => `/work/${key}`;
  const flag = (done: boolean, some = false) => (done ? 'done' as const : some ? 'now' as const : 'todo' as const);
  const graded = hazards.filter((r) => r.data.level);
  const judged = hazards.filter((r) => r.data.allow);
  const high = hazards.filter((r) => r.data.level === '높음' || r.data.allow === '줄여야 함');
  const covered = high.filter((r) => all.some((a) => a.source_id === r.id));
  const checked = actions.filter((r) => r.data.after);
  const told = (word: RegExp) => shares.some((r) => isClosed(r) && word.test(`${r.title} ${r.note}`));
  return [
    { key: 'prepare', label: '사전준비', href: path('risk-rules'), items: [
      { label: '실시규정', state: flag(rules.length > 0), href: path('risk-rules') },
      { label: '평가담당자 교육', state: flag(training.length > 0 && closed(training).length === training.length, training.length > 0), note: training.length ? `${closed(training).length}/${training.length}` : undefined, href: path('risk-training') },
      { label: '평가 일정 알리기', state: flag(told(/일정/), shares.some((r) => /일정/.test(r.title))), href: path('risk-share') }] },
    { key: 'find', label: '유해·위험요인 파악', href: path('risk-assessments'), items: [
      { label: '현장 순회점검', state: flag(closed(patrols).length > 0, patrols.length > 0), note: patrols.length ? `${closed(patrols).length}번` : undefined, href: path('patrol') },
      { label: '직원 의견·아차사고', state: flag(opinions.length + near.length > 0), note: opinions.length + near.length ? `${opinions.length + near.length}건` : undefined, href: path('opinions') },
      { label: '작업별 위험요인 적기', state: flag(hazards.length > 0), note: hazards.length ? `${hazards.length}건` : undefined, href: path('risk-assessments') }] },
    { key: 'decide', label: '위험성 결정', href: path('risk-meetings'), items: [
      { label: '평가회의', state: flag(closed(meetings).length > 0, meetings.length > 0), href: path('risk-meetings') },
      { label: '높음·보통·낮음 정하기', state: flag(hazards.length > 0 && graded.length === hazards.length, graded.length > 0), note: hazards.length ? `${graded.length}/${hazards.length}` : undefined, href: path('risk-assessments') },
      { label: '그대로 두어도 되는지 판단', state: flag(hazards.length > 0 && judged.length === hazards.length, judged.length > 0), note: hazards.length ? `${judged.length}/${hazards.length}` : undefined, href: path('risk-assessments') }] },
    { key: 'improve', label: '개선대책 수립·이행', href: path('risk-actions'), items: [
      { label: '줄여야 할 위험에 대책 세우기', state: flag(high.length > 0 ? covered.length === high.length : graded.length > 0 && graded.length === hazards.length, covered.length > 0), note: high.length ? `${covered.length}/${high.length}` : undefined, href: path('risk-actions') },
      { label: '대책 끝내기', state: flag(actions.length > 0 && closed(actions).length === actions.length, actions.length > 0), note: actions.length ? `${closed(actions).length}/${actions.length}` : undefined, href: path('risk-actions') },
      { label: '조치 후 위험 다시 확인', state: flag(actions.length > 0 && checked.length === actions.length, checked.length > 0), note: actions.length ? `${checked.length}/${actions.length}` : undefined, href: path('risk-actions') }] },
    { key: 'share', label: '결과 공유·기록 보존', href: path('risk-share'), items: [
      { label: '결과 알리기', state: flag(told(/결과/), shares.some((r) => /결과/.test(r.title))), href: path('risk-share') },
      { label: '직원 확인 받기', state: flag(shares.some((r) => isClosed(r) && r.data.attendees)), href: path('risk-share') },
      { label: '기록 보관(3년 이상)', state: flag(shares.some((r) => isClosed(r) && (r.evidence === '첨부 파일' || r.paper === '받음'))), href: path('risk-share') }] },
  ];
}
export const stepState = (s: Step): 'done' | 'now' | 'todo' => (s.items.every((i) => i.state === 'done') ? 'done' : s.items.some((i) => i.state !== 'todo') ? 'now' : 'todo');

/** 찾은 위험이 개선까지 이어지는지. */
export function flowOf(all: WorkRecord[], year: number) {
  const of = (menu: Parameters<typeof ofMenu>[1]) => ofMenu(all, menu).filter((r) => dayOf(r).startsWith(String(year)));
  const found = [...of('near-miss'), ...of('opinions').filter((r) => r.data.hazard), ...of('patrol').filter((r) => r.data.result === '조치 필요'), ...of('equipment-checks').filter((r) => r.data.result === '조치 필요')];
  const work = (menu: 'risk-assessments' | 'risk-actions') => ofMenu(all, menu).filter((r) => spans(r, year));
  const actions = work('risk-actions');
  return [
    { label: '위험 발견', note: '점검·아차사고·의견', value: found.length, href: '/work/near-miss', left: found.filter((r) => needsAction(r, all)).length },
    { label: '위험성평가', note: '위험요인 등록', value: work('risk-assessments').length, href: '/work/risk-assessments', left: 0 },
    { label: '개선조치', note: '담당자·기한', value: actions.filter((r) => !isClosed(r)).length, href: '/work/risk-actions', left: 0 },
    { label: '완료 확인', note: '사진·증빙', value: actions.filter(isClosed).length, href: '/work/risk-actions?state=done', left: 0 },
    { label: '직원 공유', note: '다음 계획에 반영', value: of('risk-share').filter(isClosed).length, href: '/work/risk-share', left: 0 },
  ];
}
