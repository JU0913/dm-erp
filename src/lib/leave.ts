// 연차 관리 규칙. 근거: 회사의 2027 연차관리대장 '규칙' 시트. 날짜는 모두 'YYYY-MM-DD' 문자열이다.
import { addDays, addMonths } from '@/lib/dates';
import type { Employee } from '@/lib/employees';

export const FIRST_YEAR = 2027;
export const LAST_YEAR = 2100;
/** 평일에 적는 기록. 앞의 넷은 연차·휴가, 뒤의 넷은 근태다. */
export const CODES = ['조', '연', '반', '공', '지', '퇴', '외', '결'] as const;
/** 주말과 공휴일에 적는 기록. */
export const OFF_CODES = ['휴'] as const;
export type Code = (typeof CODES)[number] | (typeof OFF_CODES)[number];
export const CODE_LABEL: Record<Code, string> = { 조: '조기퇴근 2시간', 연: '연차', 반: '반차', 공: '공가·경조', 지: '지각', 퇴: '개인 조퇴', 외: '외출', 결: '결근', 휴: '휴일근무' };
const ATTENDANCE = ['지', '퇴', '외', '결', '휴'] as const;
/** 연차에서 빼는 일수. 근태 기록은 연차에서 빼지 않는다. */
const costs = (earlyLeave: number): Record<Code, number> => ({ 조: earlyLeave, 연: 1, 반: 0.5, 공: 0, 지: 0, 퇴: 0, 외: 0, 결: 0, 휴: 0 });
export const codesFor = (day: string, holidays: Holidays): readonly Code[] => (isWorkday(day, holidays) ? CODES : OFF_CODES);
/** '지2 결1'처럼 근태만 모아 보여준다. */
export const attendanceText = (count: Usage['count']) => ATTENDANCE.filter((c) => count[c]).map((c) => `${c}${count[c]}`).join(' ');

export type LeaveEmployee = Pick<Employee, 'id' | 'name' | 'position' | 'hired_on' | 'left_on'> & { leave_exempt: boolean | null };
export type Entry = { employee_id: string; work_date: string; code: Code };
export type Grant = { regular: number; monthly: number; carried: number; adjustment: number; note: string;
  /** 기록이 없는 2026년에 쓴 월차. null이면 아직 확인하지 않았다. */
  prior_used: number | null;
};
type Holidays = { has(day: string): boolean };

const pad = (n: number) => String(n).padStart(2, '0');
export const dayOfWeek = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const monthRange = (year: number, month: number) => {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return { from: `${year}-${pad(month)}-01`, to: `${year}-${pad(month)}-${last}`, last };
};

/** 그 달의 모든 날. */
export const monthDays = (year: number, month: number) => Array.from({ length: monthRange(year, month).last }, (_, i) => `${year}-${pad(month)}-${pad(i + 1)}`);

/** 그 달의 평일(월~금). 공휴일도 들어 있다. */
export function weekdays(year: number, month: number): string[] {
  return monthDays(year, month).filter((d) => ![0, 6].includes(dayOfWeek(d)));
}

/** 첫 월요일이 있는 주가 1주차다. 첫 월요일 전의 며칠도 1주차에 붙인다. */
export function weekOfMonth(day: string): number {
  const date = Number(day.slice(8));
  const firstMonday = 1 + ((8 - dayOfWeek(`${day.slice(0, 8)}01`)) % 7);
  return date < firstMonday ? 1 : Math.floor((date - firstMonday) / 7) + 1;
}

export const isWorkday = (day: string, holidays: Holidays) => ![0, 6].includes(dayOfWeek(day)) && !holidays.has(day);
export const isEmployed = (e: LeaveEmployee, day: string) => e.hired_on <= day && (!e.left_on || day <= e.left_on);
export const isExempt = (e: LeaveEmployee) => e.leave_exempt ?? e.position.startsWith('대표');

/** 조기퇴근 날짜. all은 1~3주차 금요일(전원), split은 4주차에 나눠서 쉬는 이틀(보통 월·화). */
export function earlyLeaveDays(year: number, month: number, holidays: Holidays): { all: string[]; split: string[] } {
  const days = weekdays(year, month).filter((d) => !holidays.has(d));
  return {
    all: days.filter((d) => dayOfWeek(d) === 5 && weekOfMonth(d) <= 3),
    split: days.filter((d) => dayOfWeek(d) < 5 && weekOfMonth(d) === 4).slice(0, 2),
  };
}

/**
 * 조기퇴근을 배정한다. entries에는 지난달과 이번 달 기록이 있어야 한다.
 * 4주차는 지난달에 쉰 날의 반대쪽으로 보내고, 지난달 기록이 없는 사람은 인원이 적은 쪽에 넣는다. 이미 적힌 날은 건드리지 않는다.
 */
export function planMonth(year: number, month: number, employees: LeaveEmployee[], holidays: Holidays, entries: Entry[]): Entry[] {
  const codes = new Map(entries.map((e) => [`${e.employee_id}|${e.work_date}`, e.code]));
  const has = (e: LeaveEmployee, day?: string) => day !== undefined && codes.get(`${e.id}|${day}`) === '조';
  const { all, split } = earlyLeaveDays(year, month, holidays);
  const before = month === 1 ? earlyLeaveDays(year - 1, 12, holidays).split : earlyLeaveDays(year, month - 1, holidays).split;

  const groups: LeaveEmployee[][] = split.map(() => []);
  const undecided: LeaveEmployee[] = [];
  const staff = [...employees].sort((a, b) => a.hired_on.localeCompare(b.hired_on) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));
  const taken = [0, 0];
  for (const e of split.length ? staff : []) {
    const already = split.findIndex((d) => has(e, d));
    if (already >= 0) taken[already] += 1;
    else if (split.length === 2 && has(e, before[0])) groups[1].push(e);
    else if (split.length === 2 && has(e, before[1])) groups[0].push(e);
    else undecided.push(e);
  }
  for (const e of undecided) {
    if (!split.some((d) => isEmployed(e, d))) continue;
    const second = split.length === 2 && groups[1].length + taken[1] < groups[0].length + taken[0];
    groups[second ? 1 : 0].push(e);
  }

  const plan = [...all.map((day) => ({ day, people: staff })), ...split.map((day, i) => ({ day, people: groups[i] }))];
  return plan.flatMap(({ day, people }) => people
    .filter((e) => isEmployed(e, day) && !codes.has(`${e.id}|${day}`))
    .map((e) => ({ employee_id: e.id, work_date: day, code: '조' as const })));
}

/** 여러 달을 이어서 배정한다. 앞 달의 배정이 다음 달 4주차 순번에 반영된다. */
export function planMonths(year: number, months: number[], employees: LeaveEmployee[], holidays: Holidays, entries: Entry[]): Entry[] {
  const known = [...entries];
  const added: Entry[] = [];
  for (const month of months) {
    const next = planMonth(year, month, employees, holidays, known);
    known.push(...next);
    added.push(...next);
  }
  return added;
}

/**
 * 그 해에 생기는 연차의 계산값(회계연도 기준). 확정은 사람이 한다.
 * 만 1년 이상은 15일에 만 3년부터 2년마다 1일을 더하고 25일까지, 전년도 입사자는 재직일수에 비례해 0.5일 단위로 올린다.
 * 1년 미만의 월차는 매달 개근한다고 보고 그 해에 생기는 개수만 센다.
 */
export function suggestGrant(e: LeaveEmployee, year: number): Pick<Grant, 'regular' | 'monthly'> {
  if (isExempt(e)) return { regular: 0, monthly: 0 };
  const [hy, hm, hd] = e.hired_on.split('-').map(Number);
  const monthly = Array.from({ length: 11 }, (_, i) => Math.floor((hy * 12 + hm - 1 + i + 1) / 12)).filter((y) => y === year).length;
  const years = year - hy - (hm === 1 && hd === 1 ? 0 : 1);
  if (hy >= year) return { regular: 0, monthly };
  if (years >= 1) return { regular: Math.min(25, 15 + Math.floor((years - 1) / 2)), monthly };
  const day = 86_400_000;
  const worked = (Date.UTC(year, 0, 1) - Date.UTC(hy, hm - 1, hd)) / day;
  const total = (Date.UTC(year, 0, 1) - Date.UTC(year - 1, 0, 1)) / day;
  return { regular: Math.ceil((30 * worked) / total) / 2, monthly };
}

/** 그 해 입사 기념일에 입사일 기준으로 생기는 일수. 회계연도 계산값보다 많으면 화면에서 알려준다. */
export function anniversaryDays(e: LeaveEmployee, year: number): { day: string; days: number } | undefined {
  const years = year - Number(e.hired_on.slice(0, 4));
  if (years < 1 || isExempt(e)) return undefined;
  const day = e.hired_on.slice(5) === '02-29' ? `${year}-03-01` : `${year}${e.hired_on.slice(4)}`;
  return { day, days: Math.min(25, 15 + Math.floor((years - 1) / 2)) };
}

/** '정기 21 + 이월 7.5'처럼 부여 내역을 보여준다. */
export const describeGrant = (g: Grant) => ([['정기', g.regular], ['월차', g.monthly], ['이월', g.carried], ['조정', g.adjustment]] as const)
  .filter(([, n]) => n !== 0).map(([label, n], i) => `${i ? (n < 0 ? ' − ' : ' + ') : ''}${label} ${i ? Math.abs(n) : n}`).join('');

export const grantTotal = (g: Grant) => g.regular + g.monthly + g.carried + g.adjustment;

export type Usage = { count: Record<Code, number>; used: number; planned: number };

/** 기록을 세어 연차 차감을 계산한다. 쉬는 날에 남은 기록은 세지 않는다. 오늘 이후는 예정이다. */
export function summarize(entries: Entry[], holidays: Holidays, earlyLeave: number, today: string): Usage {
  const usage: Usage = { count: { 조: 0, 연: 0, 반: 0, 공: 0, 지: 0, 퇴: 0, 외: 0, 결: 0, 휴: 0 }, used: 0, planned: 0 };
  const cost = costs(earlyLeave);
  for (const { work_date, code } of entries) {
    if (!codesFor(work_date, holidays).includes(code)) continue;
    usage.count[code] += 1;
    usage[work_date <= today ? 'used' : 'planned'] += cost[code];
  }
  return usage;
}

/** 입사 첫 1년이 끝나는 날. 월차는 이날까지 쓸 수 있다. */
export const firstYearEnd = (hired: string) => addDays(addMonths(hired, 12), -1);
/** 매달 개근했을 때 월차가 생기는 날(최대 11번). */
export const accrualDays = (hired: string) => Array.from({ length: 11 }, (_, i) => addMonths(hired, i + 1));

/** 이 시스템에 기록이 없는 2026년에 생긴 월차의 날짜(매달 개근 기준). 2027년 화면에서만 쓴다. */
export const priorAccruals = (e: LeaveEmployee, year: number) =>
  year === FIRST_YEAR && !isExempt(e) && firstYearEnd(e.hired_on) >= `${FIRST_YEAR}-01-01` ? accrualDays(e.hired_on).filter((d) => d < `${FIRST_YEAR}-01-01`) : [];

type Pool = { granted: number; used: number; planned: number };
export type LeaveSplit = { until: string; old: Pool; annual: Pool };

/**
 * 먼저 끝나는 연차(이월, 1년 미만의 월차)부터 쓴 것으로 나눈다. until은 먼저 끝나는 연차를 쓸 수 있는 마지막 날.
 * accruedBy까지 생긴 월차만 부여에 넣는다. entries는 그 해 기록이어야 한다.
 */
export function splitLeave(e: LeaveEmployee, grant: Grant, entries: Entry[], holidays: Holidays, earlyLeave: number, year: number, today: string, accruedBy: string): LeaveSplit {
  const end = firstYearEnd(e.hired_on);
  const until = end >= `${year}-01-01` && end < `${year}-12-31` ? end : `${year}-12-31`;
  const accruals = accrualDays(e.hired_on).filter((d) => d >= `${year}-01-01` && d <= `${year}-12-31`);
  const available = (day: string) => grant.carried + (accruals.length ? Math.min(grant.monthly, accruals.filter((d) => d <= day).length) : grant.monthly);
  const cost = costs(earlyLeave);
  const old: Pool = { granted: available(accruedBy), used: 0, planned: 0 };
  const annual: Pool = { granted: grant.regular + grant.adjustment, used: 0, planned: 0 };
  for (const { work_date, code } of [...entries].sort((a, b) => a.work_date.localeCompare(b.work_date))) {
    if (!isWorkday(work_date, holidays)) continue;
    const key = work_date <= today ? 'used' : 'planned';
    const take = work_date <= until ? Math.min(cost[code], Math.max(0, available(work_date) - old.used - old.planned)) : 0;
    old[key] += take;
    annual[key] += cost[code] - take;
  }
  return { until, old, annual };
}

/** asOf 날에 실제로 남은 일수. 앞으로 쓸 계획은 빼지 않고, 끝난 월차는 뺀다. 음수면 더 쉰 일수다. */
export function balanceOn(e: LeaveEmployee, grant: Grant, entries: Entry[], holidays: Holidays, earlyLeave: number, year: number, asOf: string): number {
  const { until, old, annual } = splitLeave(e, grant, entries, holidays, earlyLeave, year, asOf, asOf);
  const rest = old.granted - old.used;
  return (asOf > until ? Math.min(0, rest) : rest) + annual.granted - annual.used;
}
/** 2026년에 쓴 월차를 아직 안 적어 남은 일수를 알 수 없는 직원. */
export const needsPriorUsed = (e: LeaveEmployee, grant: Grant, year: number) => priorAccruals(e, year).length > 0 && grant.prior_used === null && grant.carried === 0;

export const formatDays = (n: number) => `${Number(n.toFixed(2))}일`;

/** 주소의 연·월을 읽는다. 잘못된 값이면 오늘이 속한 달, 2027년 전이면 2027년 1월. */
export function readPeriod(year: string | undefined, month: string | undefined, today: string): { year: number; month: number } {
  const y = Number(year);
  const m = Number(month);
  const now = today < `${FIRST_YEAR}-01-01` ? { year: FIRST_YEAR, month: 1 } : { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
  const okYear = Number.isInteger(y) && y >= FIRST_YEAR && y <= LAST_YEAR;
  return {
    year: okYear ? y : now.year,
    month: Number.isInteger(m) && m >= 1 && m <= 12 ? m : okYear && y !== now.year ? 1 : now.month,
  };
}

/** 부여 일수 입력을 읽는다. 소수 둘째 자리까지, 음수는 조정에만. */
export function readGrant(form: FormData, prior = 0): { values: Grant; error?: string } {
  const values: Grant = { regular: 0, monthly: 0, carried: 0, adjustment: 0, note: String(form.get('note') ?? '').trim(), prior_used: null };
  for (const [key, label, max] of [['regular', '정기 연차', 99], ['monthly', '월차', 11], ['carried', '이월', 99], ['adjustment', '조정', 99]] as const) {
    const raw = String(form.get(key) ?? '').trim() || '0';
    if (!/^-?\d{1,2}(\.\d{1,2})?$/.test(raw)) return { values, error: `${label}은(는) 숫자로 입력해 주세요. 소수는 둘째 자리까지 됩니다.` };
    const number = Number(raw);
    if (number > max || (number < 0 && key !== 'adjustment')) return { values, error: `${label}은(는) 0부터 ${max}까지 입력할 수 있습니다.` };
    values[key] = number;
  }
  // 2026년에 생긴 월차가 있으면 이월 대신 쓴 일수를 받아 남은 일수를 계산한다.
  const used = String(form.get('prior_used') ?? '').trim();
  if (prior > 0) {
    if (used && !/^\d{1,2}(\.\d{1,2})?$/.test(used)) return { values, error: '2026년에 쓴 월차를 숫자로 입력해 주세요. 하나도 안 썼으면 0입니다.' };
    values.prior_used = used ? Number(used) : null;
    // 생긴 것보다 더 쓴 일수는 추가 휴무로 보고 2027년 연차에서 빼지 않는다.
    values.carried = used ? Math.max(0, Number((prior - Number(used)).toFixed(2))) : 0;
  }
  if (values.adjustment !== 0 && !values.note) return { values, error: '조정한 이유를 메모에 적어 주세요.' };
  if (values.note.length > 200) return { values, error: '메모는 200자까지 쓸 수 있습니다.' };
  return { values };
}
