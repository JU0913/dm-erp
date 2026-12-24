// 교육관리 계산. 누가 언제까지 몇 시간을 받아야 하는지와, 할 일에 띄울 기한을 만든다.
import { addDays, addMonths, formatDay } from '@/lib/dates';
import type { DocInput } from '@/lib/doc-engine/types';
import { WORK_KINDS } from '@/lib/employees';
import { workday, type Risk, type Routine } from '@/lib/tasks';

export const SECTIONS = ['정기교육', '법정의무교육', '신규교육', '특별교육'] as const;
export const METHODS = ['집합교육', '실시간 화상', '온라인', '외부 위탁', '자료 배포'] as const;
export const ONLINE = '온라인';
export const METHOD_LABEL: Record<(typeof METHODS)[number], string> = {
  집합교육: '집합교육', '실시간 화상': '실시간 화상교육 (강사와 실시간)', 온라인: '온라인 강의 (녹화)', '외부 위탁': '외부 위탁 (집합교육)', '자료 배포': '자료 배포·게시',
};
export { WORK_KINDS };
export const HANDOUT = '자료 배포';
/** 이 날부터 ERP로 관리한다. 그 전의 교육은 엑셀 통합관리 파일에 있다. */
export const TRAINING_START = '2027-01-01';
const HIRE_START = '2026-12-23';
export const MAX_SESSION_MINUTES = 600;

export type Course = {
  id: string; code: string; name: string; section: (typeof SECTIONS)[number]; cycle: 'half' | 'year' | 'anniversary' | 'hire' | 'event' | 'renew';
  audience: 'worker' | 'supervisor' | 'all' | 'privacy' | 'pension' | 'hire' | 'any' | 'env';
  field_minutes: number; office_minutes: number; allow_handout: boolean; monthly: boolean; plan_month: number | null; risk: Risk; law: string; guide: string; is_active: boolean;
  /** 녹화 강의로 채울 수 있는 비율(%). */
  online_percent: number;
  /** 전년도에 산재가 없어 시간을 절반으로 줄인 해. */
  halved?: number[];
};
/** 그 해의 기준으로 바꾼 교육. 줄인 해가 아니면 그대로다. */
export const forYear = (course: Course, year: number): Course =>
  (course.halved?.includes(year) ? { ...course, field_minutes: course.field_minutes / 2, office_minutes: course.office_minutes / 2, halved: undefined } : course);
export type Target = { work_kind: (typeof WORK_KINDS)[number]; supervisor_on: string | null; env_on: string | null; privacy: boolean; pension: boolean; exempt: boolean };
export type Person = { id: string; name: string; department: string; position: string; hired_on: string; left_on: string | null; target: Target | null };
export type Attendee = { id: string; name: string; minutes: number };
export type Session = {
  id: string; course_id: string; status: 'planned' | 'done'; held_on: string; starts_at: string | null; ends_at: string | null; minutes: number;
  method: (typeof METHODS)[number]; place: string; instructor: string; content: string; materials: string; note: string; attendees: Attendee[];
};
/** 연간 일정마다 미리 정해 둔 내용. 비어 있으면 교육 종류의 기본값을 쓴다. */
export type Plan = {
  course_id: string; slot: string; held_on: string | null; starts_at: string | null; ends_at: string | null; field_minutes: number | null; office_minutes: number | null;
  method: (typeof METHODS)[number] | null; place: string; instructor: string; content: string; materials: string; skipped: boolean;
};
const SLOT = /^\d{4}(-\d{2}(-\d{2}:[0-9a-f-]{36})?)?$/;
export const isSlot = (slot: string) => SLOT.test(slot);
export const planOf = (plans: Plan[], courseId: string, slot: string) => plans.find((p) => p.course_id === courseId && p.slot === slot);
type Holidays = { has(day: string): boolean };
type Period = { key: string; from: string; to: string };

/** 구분을 아직 적지 않은 직원은 빠뜨리지 않도록 모든 교육의 대상으로 본다. 대표는 직위로 알아본다. */
export const targetOf = (p: Person): Target =>
  p.target ?? { work_kind: p.position.startsWith('대표') ? '대표' : '현장직', supervisor_on: null, env_on: null, privacy: true, pension: !p.position.startsWith('대표'), exempt: false };

export function isTarget(course: Course, person: Person): boolean {
  const t = targetOf(person);
  if (t.exempt) return false;
  switch (course.audience) {
    case 'worker': return t.work_kind !== '대표' && !t.supervisor_on;
    case 'supervisor': return Boolean(t.supervisor_on);
    case 'env': return Boolean(t.env_on);
    case 'privacy': return t.privacy;
    case 'pension': return t.pension;
    case 'hire': return t.work_kind !== '대표';
    default: return true;
  }
}
export const requiredMinutes = (course: Course, person: Person) => (targetOf(person).work_kind === '사무직' ? course.office_minutes : course.field_minutes);
const employedOn = (p: Person, day: string) => p.hired_on <= day && (!p.left_on || p.left_on >= day);

/** 그 날이 들어 있는 교육 기간. 필요할 때 하는 교육은 없다. */
export function periodOf(course: Course, person: Person | null, on: string): Period | null {
  const y = Number(on.slice(0, 4));
  if (course.cycle === 'year') return { key: `${y}`, from: `${y}-01-01`, to: `${y}-12-31` };
  if (course.cycle === 'half') return on < `${y}-07-01` ? { key: `${y}-H1`, from: `${y}-01-01`, to: `${y}-06-30` } : { key: `${y}-H2`, from: `${y}-07-01`, to: `${y}-12-31` };
  if (course.cycle === 'hire' && person) return { key: 'in', from: person.hired_on, to: '9999-12-31' };
  const start = person && targetOf(person).supervisor_on;
  if (course.cycle !== 'anniversary' || !start || start > on) return null;
  let n = y - Number(start.slice(0, 4));
  if (addMonths(start, n * 12) > on) n -= 1;
  const from = addMonths(start, n * 12);
  return { key: from, from, to: addDays(addMonths(start, (n + 1) * 12), -1) };
}

/** 환경기술인 교육 기한. 임명된 날부터 1년 안에 받고, 받은 날부터 3년마다 다시 받는다. */
export function renewal(course: Course, person: Person, sessions: Session[]): { last: string | null; due: string } {
  const last = sessions.filter((s) => s.course_id === course.id && s.status === 'done' && s.attendees.some((a) => a.id === person.id)).map((s) => s.held_on).sort().at(-1) ?? null;
  const first = addDays(addMonths(targetOf(person).env_on!, 12), -1);
  const next = last && addDays(addMonths(last, 36), -1);
  return { last, due: next && next > first ? next : first };
}

export type Progress = { person: Person; required: number; minutes: number; times: number; done: boolean; /** 온라인 한도를 넘어 인정되지 않은 시간 */ over?: number };
/** 한 사람이 그 기간에 받은 시간. 예정인 교육은 세지 않는다. */
export function progressOf(raw: Course, person: Person, period: Period, sessions: Session[]): Progress {
  const course = forYear(raw, Number(period.from.slice(0, 4)));
  const required = requiredMinutes(course, person);
  let [live, online, times, handout] = [0, 0, 0, false];
  for (const s of sessions) {
    if (s.course_id !== course.id || s.status !== 'done' || s.held_on < period.from || s.held_on > period.to) continue;
    const mine = s.attendees.find((a) => a.id === person.id);
    if (!mine) continue;
    if (s.method === HANDOUT) handout ||= course.allow_handout;
    else {
      if (s.method === ONLINE) online += mine.minutes;
      else live += mine.minutes;
      times += 1;
    }
  }
  const accepted = required && course.online_percent < 100 ? Math.min(online, Math.floor((required * course.online_percent) / 100)) : online;
  const minutes = live + accepted;
  return { person, required, minutes, times: times + Number(handout), done: handout || (required ? minutes >= required : times > 0), ...(online > accepted && { over: online - accepted }) };
}

export type Group = { period: Period; label: string; rows: Progress[] };
export function periodLabel(course: Course, period: Period): string {
  const year = Number(period.from.slice(0, 4));
  if (course.cycle === 'half') return `${year}년 ${period.key.endsWith('H1') ? '상반기' : '하반기'}`;
  if (course.cycle === 'anniversary') return `${formatDay(period.from)}부터 1년`;
  return course.cycle === 'hire' ? '입사할 때' : `${year}년`;
}
/** 그 날 한 교육을 언제의 이수로 세는지. */
export function countedIn(course: Course, day: string): string {
  const period = ['half', 'year'].includes(course.cycle) ? periodOf(course, null, day) : null;
  return period ? periodLabel(course, period) : `${Number(day.slice(0, 4))}년`;
}
/** 그 해의 이수 현황. 지금 다니는 사람만, 끝난 기간은 마지막 날에 다니던 사람만 센다. */
export function yearGroups(course: Course, people: Person[], sessions: Session[], year: number, today: string): Group[] {
  const [first, last] = [`${year}-01-01`, `${year}-12-31`];
  const targets = people.filter((p) => isTarget(course, p));
  const now = today < first ? first : today > last ? last : today;
  if (course.cycle === 'hire') {
    const rows = targets.filter((p) => p.hired_on >= HIRE_START && p.hired_on >= first && p.hired_on <= last).map((p) => progressOf(course, p, periodOf(course, p, last)!, sessions));
    return rows.length ? [{ period: { key: 'in', from: first, to: last }, label: `${year}년 입사자`, rows }] : [];
  }
  if (course.cycle === 'renew') {
    return targets.filter((p) => employedOn(p, now)).map((person) => {
      const { last: held, due } = renewal(course, person, sessions);
      return { period: { key: due, from: first, to: due }, label: `다음 기한 ${formatDay(due)}`, rows: [{ person, required: 0, minutes: 0, times: Number(Boolean(held)), done: Boolean(held) && due >= today }] };
    });
  }
  if (course.cycle === 'anniversary') {
    return targets.filter((p) => employedOn(p, now)).flatMap((p) => {
      const period = periodOf(course, p, now);
      return period ? [{ period, label: periodLabel(course, period), rows: [progressOf(course, p, period, sessions)] }] : [];
    });
  }
  return (course.cycle === 'half' ? [first, `${year}-07-01`] : course.cycle === 'year' ? [first] : []).map((on) => {
    const period = periodOf(course, null, on)!;
    return { period, label: periodLabel(course, period), rows: groupRows(course, period, targets, sessions, today) };
  });
}
function groupRows(course: Course, period: Period, targets: Person[], sessions: Session[], today: string): Progress[] {
  // 앞으로 올 기간은 시작할 때, 지난 기간은 끝날 때 다니는 사람으로 센다.
  const on = today < period.from ? period.from : today > period.to ? period.to : today;
  return targets.filter((p) => p.hired_on <= on && (!p.left_on || p.left_on >= on)).map((p) => progressOf(course, p, period, sessions));
}

export const hours = (minutes: number) => (minutes % 60 === 0 ? `${minutes / 60}시간` : minutes < 60 ? `${minutes}분` : `${Math.floor(minutes / 60)}시간 ${minutes % 60}분`);
/** 받은 만큼을 짧게. 시간 기준이 없으면 횟수로 보여준다. */
export const progressText = ({ required, minutes, times, done, over }: Progress) =>
  required ? `${done && minutes < required ? '자료 받음' : `${hours(minutes)} / ${hours(required)}`}${over ? ` (온라인 ${hours(over)}은 한도를 넘어 빠짐)` : ''}` : times ? `${times}회 받음` : '아직';

const DAY_MINUTES = 480;
/** 현장직과 사무직의 시간이 다른 교육인지. */
export const hasOfficeTime = (course: Course) => course.field_minutes !== course.office_minutes;
/** 한 번에 하는 교육 시간. 일정에서 정한 시간이 먼저이고, 없으면 매달 하는 교육은 반기 시간의 1/6, 나머지는 하루 8시간까지로 본다. */
export function sessionMinutes(course: Course, plan?: Plan): { field: number; office: number } {
  const usual = (total: number) => Math.min(Math.round(total / (course.monthly ? 6 : 1)), DAY_MINUTES);
  const field = plan?.field_minutes ?? usual(course.field_minutes);
  return { field, office: hasOfficeTime(course) ? plan?.office_minutes ?? (plan?.field_minutes ? officeMinutes(course, field) : usual(course.office_minutes)) : field };
}
/** 전체 시간을 바꾸면 사무직은 법정 비율만큼 받는 것으로 채운다. */
export const officeMinutes = (course: Course, minutes: number) => (hasOfficeTime(course) ? Math.round((minutes * course.office_minutes) / course.field_minutes) : minutes);

const LAG_DAYS = 60;
const AHEAD_DAYS = 31;
/** 정해진 날에만 열리는 외부 교육이라 여섯 달 전부터 신청하게 한다. */
const RENEW_AHEAD_MONTHS = 6;
export const sessionHref = (course: Course, slot: string) => `/training/sessions?new&course=${course.code}&slot=${encodeURIComponent(slot)}`;
const names = (rows: Progress[]) => rows.map((r) => `${r.person.name}${r.required && r.minutes ? `(${hours(r.required - r.minutes)} 남음)` : ''}`).join(', ');

/** 할 일에 띄울 교육. 기록을 마치면 저절로 사라진다. */
export function trainingRoutines({ courses, people, sessions, plans = [], today, holidays }: { courses: Course[]; people: Person[]; sessions: Session[]; plans?: Plan[]; today: string; holidays: Holidays }): Routine[] {
  const list: Routine[] = [];
  const first = (day: string) => workday(day, 1, holidays);
  const last = (day: string) => workday(day, -1, holidays);
  const base = today < TRAINING_START ? TRAINING_START : today;
  const make = (course: Course, r: { key: string; title: string; guide: string; from: string; by: string; due: string; within: [string, string]; slot: string }) => {
    const { within: [start, end], slot, ...rest } = r;
    // 일정에서 날을 정했으면 그날까지로 본다. 그날이 지났으면 원래 마감으로 돌아간다.
    const day = planOf(plans, course.id, slot)?.held_on;
    if (day && day >= today && day <= r.due) rest.by = day;
    const planned = sessions.find((s) => s.course_id === course.id && s.status === 'planned' && s.held_on >= start && s.held_on <= end);
    list.push({
      ...rest, key: `training:${course.code}:${r.key}`, from: rest.from > rest.by ? rest.by : rest.from, risk: course.risk, recorded: true,
      href: planned ? `/training/sessions?id=${planned.id}` : sessionHref(course, slot), label: planned ? `${formatDay(planned.held_on)} 예정 교육 열기` : '교육 기록하기',
    });
  };
  for (const course of courses.filter((c) => c.is_active)) {
    const targets = people.filter((p) => isTarget(course, p));
    if (course.cycle === 'hire' || course.cycle === 'anniversary') {
      for (const p of targets.filter((x) => !x.left_on || x.left_on >= today)) {
        if (course.cycle === 'hire' && p.hired_on < HIRE_START) continue;
        const periods = course.cycle === 'hire' ? [periodOf(course, p, today)] : [addDays(today, -LAG_DAYS), today, addDays(today, AHEAD_DAYS)].map((on) => periodOf(course, p, on));
        for (const period of new Map(periods.flatMap((x) => (x ? [[x.key, x] as const] : []))).values()) {
          const state = progressOf(course, p, period, sessions);
          if (state.done || period.to < HIRE_START) continue;
          const hire = course.cycle === 'hire';
          make(course, {
            key: `${period.key}:${p.id}`, title: `${course.name} · ${p.name}`, from: hire ? addDays(p.hired_on, -7) : first(period.from), by: hire ? p.hired_on : last(period.to), due: hire ? p.hired_on : period.to,
            guide: `${course.guide} 지금까지 ${progressText(state)}입니다.`, within: [period.from, period.to], slot: `${hire ? p.hired_on : period.to}:${p.id}`,
          });
        }
      }
      continue;
    }
    if (course.cycle === 'renew') {
      for (const p of targets.filter((x) => !x.left_on || x.left_on >= today)) {
        const { last: held, due } = renewal(course, p, sessions);
        make(course, {
          key: `${due}:${p.id}`, title: `${course.name}(${held ? '보수' : '신규'}) · ${p.name}`, from: first(addMonths(due, -RENEW_AHEAD_MONTHS)), by: last(due), due,
          guide: `${course.guide} ${held ? `마지막으로 받은 날은 ${formatDay(held)}입니다.` : '아직 받은 기록이 없습니다.'}`, within: [today, due], slot: `${due}:${p.id}`,
        });
      }
      continue;
    }
    if (course.cycle === 'event') continue;
    const periods = new Map([addDays(today, -LAG_DAYS), base, addDays(today, AHEAD_DAYS)].map((on) => periodOf(course, null, on)!).filter((p) => p.from >= TRAINING_START).map((p) => [p.key, p]));
    for (const period of periods.values()) {
      const short = groupRows(course, period, targets, sessions, today).filter((r) => !r.done);
      if (!short.length) continue;
      const guide = `${course.guide} 아직 안 끝난 사람: ${names(short)}`;
      if (course.cycle === 'half') {
        const from = first(`${period.to.slice(0, 7)}-15`);
        make(course, { key: period.key, title: `${periodLabel(course, period)} 안전보건교육 시간 채우기 (${short.length}명 남음)`, guide, from, by: last(period.to), due: period.to, within: [from, period.to], slot: period.to.slice(0, 7) });
      } else {
        // 정한 달을 넘기면 법정 기한인 연말까지로 바꿔 보여준다.
        const month = `${period.key}-${String(course.plan_month ?? 12).padStart(2, '0')}-01`;
        const planEnd = last(addDays(addMonths(month, 1), -1));
        make(course, { key: period.key, title: `${period.key}년 ${course.name} (${short.length}명 남음)`, guide, from: first(month), by: today <= planEnd ? planEnd : last(period.to), due: period.to, within: [period.from, period.to], slot: period.key });
      }
    }
    if (!course.monthly) continue;
    const thisMonth = `${base.slice(0, 7)}-01`;
    for (const start of [-1, 0, 1].map((n) => addMonths(thisMonth, n)).filter((m) => m >= TRAINING_START)) {
      const end = addDays(addMonths(start, 1), -1);
      const period = periodOf(course, null, start)!;
      const held = sessions.some((s) => s.course_id === course.id && s.status === 'done' && s.held_on >= start && s.held_on <= end);
      if (held || planOf(plans, course.id, start.slice(0, 7))?.skipped || groupRows(course, period, targets, sessions, today).every((r) => r.done)) continue;
      make(course, { key: start.slice(0, 7), title: `${Number(start.slice(0, 4))}년 ${Number(start.slice(5, 7))}월 안전보건교육 하기`, guide: course.guide, from: first(start), by: last(end), due: end, within: [start, end], slot: start.slice(0, 7) });
    }
  }
  return list;
}
const time = (t: string) => t.slice(0, 5);
const dayText = (s: { held_on: string; starts_at: string | null; ends_at: string | null }) => `${formatDay(s.held_on)}${s.starts_at && s.ends_at ? ` ${time(s.starts_at)}~${time(s.ends_at)}` : ''}`;
export type PlanItem = {
  month: number; course: Course; detail: string; when: string; state: '실시' | '예정' | '계획' | '늦음' | '안 함'; href: string;
  /** 그 교육의 시간(분). 반기 합계를 내는 데 쓴다. */
  minutes: { field: number; office: number };
  /** 아직 기록하지 않은 일정이면 고칠 수 있는 자리. */
  slot?: string;
};
const kindText = (c: Course, m: { field: number; office: number }) => (hasOfficeTime(c) ? `현장직 ${hours(m.field)}, 사무직 ${hours(m.office)}` : m.field ? hours(m.field) : '');
const longest = (s: Session, people: Person[], office: boolean) =>
  Math.max(0, ...s.attendees.filter((a) => people.some((p) => p.id === a.id && (targetOf(p).work_kind === '사무직') === office)).map((a) => a.minutes));
/** 한 해의 교육 일정. 한 교육과 예정한 교육은 그 달에, 남은 교육은 정해 둔 날이나 하기로 한 달, 기한이 있는 달에 넣는다. */
export function yearPlan({ courses, people, sessions, plans = [], year, today }: { courses: Course[]; people: Person[]; sessions: Session[]; plans?: Plan[]; year: number; today: string }): PlanItem[] {
  const list: PlanItem[] = [];
  const order = new Map(courses.map((c, i) => [c.id, i]));
  const inYear = (day: string) => day.startsWith(`${year}-`);
  const month = (day: string) => Number(day.slice(5, 7));
  for (const raw of courses.filter((c) => c.is_active)) {
    const course = forYear(raw, year);
    const mine = sessions.filter((s) => s.course_id === course.id && inYear(s.held_on));
    for (const s of mine) {
      list.push({
        month: month(s.held_on), course, detail: [`${s.attendees.length}명`, s.minutes && hours(s.minutes)].filter(Boolean).join(', '), when: dayText(s), minutes: { field: longest(s, people, false), office: longest(s, people, true) },
        state: s.status === 'done' ? '실시' : s.held_on < today ? '늦음' : '예정', href: `/training/sessions?id=${s.id}`,
      });
    }
    const add = (slot: string, m: number, who: string, when: string, due: string, basis = course) => {
      const plan = planOf(plans, course.id, slot);
      const minutes = sessionMinutes(basis, plan);
      const total = !basis.monthly && basis.field_minutes > DAY_MINUTES ? hours(basis.field_minutes) : kindText(basis, minutes);
      const skipped = Boolean(plan?.skipped);
      list.push({
        month: plan?.held_on && inYear(plan.held_on) ? month(plan.held_on) : m, course, detail: [who, total].filter(Boolean).join(', '), when: skipped ? '이 달은 하지 않음' : plan?.held_on ? dayText({ ...plan, held_on: plan.held_on }) : when,
        minutes: skipped ? { field: 0, office: 0 } : minutes, state: skipped ? '안 함' : (plan?.held_on ?? due) < today ? '늦음' : '계획', slot, href: `/training/plan?y=${year}&course=${course.code}&slot=${encodeURIComponent(slot)}`,
      });
    };
    const targets = people.filter((p) => isTarget(course, p));
    if (['privacy', 'pension', 'supervisor', 'env'].includes(course.audience) && !targets.length) continue;
    const waiting = mine.some((s) => s.status === 'planned' && s.held_on >= today);
    if (course.monthly) {
      for (let m = 1; m <= 12; m += 1) {
        const slot = `${year}-${String(m).padStart(2, '0')}`;
        const rows = groupRows(course, periodOf(course, null, `${slot}-01`)!, targets, sessions, today);
        if (mine.some((s) => month(s.held_on) === m) || !rows.some((r) => !r.done)) continue;
        add(slot, m, '', `${m}월 중`, addDays(addMonths(`${slot}-01`, 1), -1));
      }
    } else if (course.cycle === 'year') {
      const rows = groupRows(course, periodOf(course, null, `${year}-01-01`)!, targets, sessions, today);
      const left = rows.filter((r) => !r.done).length;
      const m = course.plan_month ?? 12;
      if (left && !waiting) add(`${year}`, m, left < rows.length ? `${left}명 남음` : `${rows.length}명`, `${m}월 중`, addDays(addMonths(`${year}-${String(m).padStart(2, '0')}-01`, 1), -1));
    } else if (course.cycle !== 'event' && !waiting) {
      for (const p of targets.filter((x) => !x.left_on || x.left_on >= today)) {
        let due: string | null = null;
        let basis = course;
        if (course.cycle === 'renew') due = renewal(course, p, sessions).due;
        else if (course.cycle === 'hire') due = p.hired_on >= HIRE_START && !progressOf(course, p, periodOf(course, p, today)!, sessions).done ? p.hired_on : null;
        else {
          const period = periodOf(course, p, `${year}-01-01`) ?? periodOf(course, p, `${year}-12-31`);
          if (period) basis = forYear(raw, Number(period.from.slice(0, 4)));
          due = period && !progressOf(raw, p, period, sessions).done ? period.to : null;
        }
        if (due && inYear(due)) add(`${due}:${p.id}`, month(due), p.name, `${month(due)}월 ${Number(due.slice(8))}일까지`, due, basis);
      }
    }
  }
  return list.sort((a, b) => a.month - b.month || order.get(a.course.id)! - order.get(b.course.id)! || a.when.localeCompare(b.when));
}
/** 매달 하는 교육을 일정대로 하면 반기에 몇 시간이 되는지. 모자라면 알려준다. */
export function halfTotals(course: Course, items: PlanItem[], people: Person[]) {
  const has = (office: boolean) => people.some((p) => isTarget(course, p) && (targetOf(p).work_kind === '사무직') === office);
  return [1, 7].map((start) => {
    const mine = items.filter((i) => i.course.id === course.id && i.month >= start && i.month < start + 6);
    const [field, office] = (['field', 'office'] as const).map((k) => mine.reduce((sum, i) => sum + i.minutes[k], 0));
    return { label: start === 1 ? '상반기' : '하반기', field, office, short: (has(false) && field < course.field_minutes) || (has(true) && office < course.office_minutes) };
  });
}
/** 대상을 아직 정하지 않아 일정에 넣지 못한 교육. */
export const withoutTargets = (courses: Course[], people: Person[]) => courses.filter((c) => c.is_active && c.cycle !== 'event' && !people.some((p) => isTarget(c, p)));

/** 연간 교육계획서에 채울 값. 예정일은 날짜를 정했을 때만 적고, 아니면 손으로 적게 '월 중'으로 둔다. */
export function planInput(year: number, items: PlanItem[]): DocInput {
  const used = [...new Set(items.map((i) => i.course))];
  return {
    year: `${year}년`,
    plan: items.map((i) => ({ month: `${i.month}월`, course: i.course.name, detail: i.detail, day: i.when.replace(/^\d{4}년 /, ''), done: i.state === '실시' || i.state === '안 함' ? i.state : null })),
    basis: used.filter((c) => c.law).map((c) => `· ${c.name}: ${c.law}`).join('\n') || null,
  };
}

/** 'training:safety:2027-01'에서 교육 코드를 꺼낸다. */
export const trainingCode = (key: string) => key.match(/^training:([a-z_]{1,30}):/)?.[1];

/** 'session:<id>'. 교육 기록에서 만든 문서에 남기는 표시. */
export const sessionKey = (id: string) => `session:${id}`;
export const keySession = (key: string) => key.match(/^session:([0-9a-f-]{36})$/)?.[1];

export function heldText(s: Session): string {
  return `${formatDay(s.held_on)}${s.starts_at && s.ends_at ? ` ${time(s.starts_at)} ~ ${time(s.ends_at)} (${hours(s.minutes)})` : ''}`;
}
/** 교육일지에 채울 값. 예정인 교육은 인원과 미참석자를 비워 두고 손으로 적게 한다. */
export function logInput(session: Session, course: Course, people: Person[]): DocInput {
  const targets = people.filter((p) => employedOn(p, session.held_on) && isTarget(course, p));
  const absent = targets.filter((p) => !session.attendees.some((a) => a.id === p.id));
  const byId = new Map(people.map((p) => [p.id, p]));
  const done = session.status === 'done';
  const handout = session.method === HANDOUT;
  return {
    course: course.name, section: course.section, held: heldText(session), place: session.place || null, method: METHOD_LABEL[session.method], instructor: session.instructor || null,
    count: course.audience === 'any' ? (done ? `참석 ${session.attendees.length}명` : null) : done ? `대상 ${targets.length}명 / 참석 ${targets.length - absent.length}명 / 미참석 ${absent.length}명` : `대상 ${targets.length}명 / 참석     명`,
    absent: done && course.audience !== 'any' ? absent.map((p) => p.name).join(', ') || '없음' : null, content: session.content || null, materials: session.materials || null, note: session.note || null,
    statement: handout ? '위 교육 자료를 받아 내용을 확인했습니다. 받은 사람만 본인이 직접 서명합니다.' : '위 교육에 참석했습니다. 실제로 참석한 사람만 본인이 직접 서명합니다.',
    people: session.attendees.map((a) => {
      const p = byId.get(a.id);
      return { name: a.name, team: [p?.department, p?.position].filter(Boolean).join(' ') || null, minutes: handout ? '자료 받음' : hours(a.minutes) };
    }),
  };
}

/** 시작과 끝 사이의 분. 끝이 더 이르면 0. */
export const spanMinutes = (from: string, to: string) => Math.max(0, (Date.parse(`2000-01-01T${to.slice(0, 5)}Z`) - Date.parse(`2000-01-01T${from.slice(0, 5)}Z`)) / 60_000) || 0;
/** 일정을 저장하기 전에 확인한다. */
export function checkPlan(p: Plan, course: Course): string | undefined {
  if (p.skipped) return undefined;
  if (p.method === HANDOUT && !course.allow_handout) return `${course.name}은(는) 자료를 나눠 주는 것만으로는 인정되지 않습니다. 교육 방법을 바꿔 주세요.`;
  if (p.held_on && p.slot.includes(':') && p.held_on > p.slot.slice(0, 10)) return `기한인 ${formatDay(p.slot.slice(0, 10))}보다 늦습니다. 그 전으로 정해 주세요.`;
  if (p.held_on && !p.slot.includes(':') && !p.held_on.startsWith(p.slot)) return p.slot.length === 7 ? `${Number(p.slot.slice(5))}월 일정입니다. 그 달의 날짜로 정해 주세요.` : `${p.slot}년 안의 날짜로 정해 주세요.`;
  if (Boolean(p.starts_at) !== Boolean(p.ends_at)) return '시작과 끝 시각은 함께 입력해 주세요.';
  if (!p.starts_at || !p.ends_at) return undefined;
  const span = spanMinutes(p.starts_at, p.ends_at);
  if (!span) return '끝난 시각은 시작 시각보다 늦어야 합니다.';
  const longer = Math.max(p.field_minutes ?? 0, p.office_minutes ?? 0);
  return longer > span ? `교육 시간(${hours(longer)})이 시작부터 끝까지의 시간(${hours(span)})보다 깁니다.` : undefined;
}

export type SessionInput = Omit<Session, 'id' | 'attendees'> & { attendees: Attendee[] };
/** 교육 기록을 저장하기 전에 확인한다. 문제가 있으면 알려줄 말을 준다. */
export function checkSession(s: SessionInput, course: Course, today: string): string | undefined {
  if (s.status === 'done' && s.held_on > today) return '아직 하지 않은 교육입니다. 진행 상태를 예정으로 두세요.';
  if (!s.attendees.length) return '참석한 사람을 한 명 이상 골라 주세요.';
  if (s.method === HANDOUT) return course.allow_handout ? undefined : `${course.name}은(는) 자료를 나눠 주는 것만으로는 인정되지 않습니다. 교육 방법을 바꿔 주세요.`;
  if (!s.starts_at || !s.ends_at) return '시작 시각과 끝난 시각을 입력해 주세요.';
  const span = spanMinutes(s.starts_at, s.ends_at);
  if (!span) return '끝난 시각은 시작 시각보다 늦어야 합니다.';
  if (!Number.isInteger(s.minutes) || s.minutes < 1) return '교육 시간을 분 단위로 입력해 주세요.';
  if (s.minutes > MAX_SESSION_MINUTES) return '하루에 10시간을 넘길 수 없습니다. 여러 날에 했다면 날짜마다 따로 기록하세요.';
  if (s.minutes > span) return `교육 시간(${hours(s.minutes)})이 시작부터 끝까지의 시간(${hours(span)})보다 깁니다.`;
  const wrong = s.attendees.find((a) => !Number.isInteger(a.minutes) || a.minutes < 1 || a.minutes > s.minutes);
  return wrong && `${wrong.name}의 받은 시간을 확인해 주세요. 1분부터 ${s.minutes}분까지 적을 수 있습니다.`;
}
