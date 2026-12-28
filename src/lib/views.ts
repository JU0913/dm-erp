// 메뉴별 화면(src/config/views.ts)에 쓰는 계산. 모두 저장된 기록에서 만든다.
import { addDays, addMonths } from '@/lib/dates';
import { checkOf, dayOf, isClosed, sum, type WorkRecord } from '@/lib/work';

const DAY = 86_400_000;
export const daysBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / DAY);
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
export const mondayOf = (day: string) => addDays(day, -((weekday(day) + 6) % 7));
export const isDay = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v));
export const isMonth = (v?: string): v is string => /^20\d\d-(0[1-9]|1[0-2])$/.test(v ?? '');
/** 'D-3', '오늘', '3일 지남' */
export const dday = (due: string, today: string) => { const n = daysBetween(today, due); return n > 0 ? `D-${n}` : n === 0 ? '오늘' : `${-n}일 지남`; };

/** 기간 막대. 지금부터 앞 6달, 뒤 12달을 한 화면에 놓는다. */
export function periodAxis(today: string) {
  const from = addMonths(`${today.slice(0, 7)}-01`, -6);
  const to = addMonths(from, 18);
  const total = daysBetween(from, to);
  const at = (day: string) => Math.max(0, Math.min(100, (daysBetween(from, day) / total) * 100));
  return { from, to, at, months: Array.from({ length: 18 }, (_, i) => addMonths(from, i)) };
}
export type PeriodBar = { record: WorkRecord; left: number; width: number; /** 화면 밖에서 이어진다 */ before: boolean; after: boolean };
export function periodBars(records: WorkRecord[], start: string | undefined, today: string): PeriodBar[] {
  const axis = periodAxis(today);
  return records.filter((r) => !isClosed(r)).map((record) => {
    const begin = start && isDay(record.data[start]) ? (record.data[start] as string) : null;
    const left = begin ? axis.at(begin) : 0;
    const right = record.due_on ? axis.at(record.due_on) : 100;
    return { record, left, width: Math.max(1, right - left), before: !begin || begin < axis.from, after: !record.due_on || record.due_on > axis.to };
  }).sort((a, b) => (a.record.due_on ?? '9999').localeCompare(b.record.due_on ?? '9999'));
}

/** 달력 칸. 일요일부터 시작하고 앞뒤 빈칸은 null. */
export function monthCells(month: string): (string | null)[] {
  const first = `${month}-01`;
  const count = daysBetween(first, addMonths(first, 1));
  const cells = [...Array<null>(weekday(first)).fill(null), ...Array.from({ length: count }, (_, i) => addDays(first, i))];
  return [...cells, ...Array<null>((7 - (cells.length % 7)) % 7).fill(null)];
}
/** 달력에 놓을 날. 끝냈으면 끝낸 날, 아니면 기한. */
export const calendarDay = (r: WorkRecord) => r.done_on ?? r.due_on ?? dayOf(r);
/** 날마다 적는 일지에서 빠진 날. 처음 적은 날부터 어제까지, 주말과 휴일을 빼고 센다. */
export function missedDays(records: WorkRecord[], month: string, today: string, holidays: { has(day: string): boolean }): string[] {
  const days = new Set(records.filter((r) => r.status === '완료').map(calendarDay));
  const first = [...days].sort()[0];
  if (!first) return [];
  return monthCells(month).filter((d): d is string => Boolean(d) && d! >= first && d! < today && ![0, 6].includes(weekday(d!)) && !holidays.has(d!) && !days.has(d!));
}

export type Week = { from: string; to: string; days: { day: string; records: WorkRecord[] }[] };
/** 월요일부터 금요일까지. 주말에 적은 것이 있으면 그날도 보인다. */
export function weekOf(records: WorkRecord[], day: string): Week {
  const from = mondayOf(day);
  const days = Array.from({ length: 7 }, (_, i) => addDays(from, i)).map((d) => ({ day: d, records: records.filter((r) => (r.due_on ?? dayOf(r)) === d) })).filter((d, i) => i < 5 || d.records.length);
  return { from, to: days.at(-1)!.day, days };
}
export type WeekRow = { from: string; to: string; total: number; done: number };
export function weekRows(records: WorkRecord[]): WeekRow[] {
  const weeks = new Map<string, WorkRecord[]>();
  for (const r of records) { const key = mondayOf(r.due_on ?? dayOf(r)); weeks.set(key, [...(weeks.get(key) ?? []), r]); }
  return [...weeks].map(([from, list]) => ({ from, to: addDays(from, 4), total: list.length, done: list.filter(isClosed).length })).sort((a, b) => b.from.localeCompare(a.from));
}

export type Clock = { key: string; title: string; equipment: string | null; last: WorkRecord | null; open: WorkRecord | null; percent: number };
/** 같은 대상끼리 묶어 지난번과 다음 기한을 잇는다. */
export function clocks(records: WorkRecord[], today: string): Clock[] {
  const groups = new Map<string, WorkRecord[]>();
  for (const r of records) { const key = `${checkOf(r) ?? r.data.type ?? ''}|${r.equipment_id ?? r.title}`; groups.set(key, [...(groups.get(key) ?? []), r]); }
  return [...groups].map(([key, list]): Clock => {
    const last = list.filter((r) => r.status === '완료').sort((a, b) => b.done_on!.localeCompare(a.done_on!))[0] ?? null;
    const open = list.filter((r) => !isClosed(r)).sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9'))[0] ?? null;
    const due = open?.due_on;
    const from = last?.done_on ?? (due ? addDays(due, -365) : today);
    const span = due ? Math.max(1, daysBetween(from, due)) : 1;
    return { key, title: (open ?? last ?? list[0]).title, equipment: (open ?? last ?? list[0]).equipment_id, last, open, percent: due ? Math.max(3, Math.min(100, Math.round((daysBetween(from, today) / span) * 100))) : 0 };
  }).sort((a, b) => (a.open?.due_on ?? '9999').localeCompare(b.open?.due_on ?? '9999') || a.title.localeCompare(b.title));
}

/** 매출은 받을 돈, 매입은 줄 돈. 완료하지 않은 것만 센다. */
export function tradeOf(records: WorkRecord[], today: string) {
  const open = records.filter((r) => !isClosed(r)).sort((a, b) => (a.due_on ?? '9').localeCompare(b.due_on ?? '9'));
  const [receive, pay] = [open.filter((r) => r.data.type === '매출'), open.filter((r) => r.data.type === '매입')];
  const late = receive.filter((r) => r.due_on && r.due_on < today);
  const week = receive.filter((r) => r.due_on && r.due_on >= today && r.due_on <= addDays(today, 6));
  return { receive, pay, late: sum(late), lateCount: late.length, week: sum(week), later: sum(receive) - sum(late) - sum(week) };
}

export type Total = { key: string; amount: number; spent: number; records: WorkRecord[] };
export function totalsOf(records: WorkRecord[], amount: string, by?: string, spent?: string): Total[] {
  const groups = new Map<string, WorkRecord[]>();
  for (const r of records) { const key = by ? String(r.data[by] ?? '구분 없음') : r.id; groups.set(key, [...(groups.get(key) ?? []), r]); }
  return [...groups].map(([key, list]) => ({ key: by ? key : list[0].title, amount: sum(list, amount), spent: spent ? sum(list, spent) : 0, records: list })).sort((a, b) => b.amount - a.amount);
}

export const RISK_LEVELS = ['높음', '보통', '낮음'] as const;
/** 작업마다 위험요인을 모은다. */
export function riskGroups(records: WorkRecord[]) {
  const groups = new Map<string, WorkRecord[]>();
  for (const r of records) groups.set(r.title, [...(groups.get(r.title) ?? []), r]);
  const rank = (r: WorkRecord) => { const n = RISK_LEVELS.findIndex((l) => l === r.data.level); return n < 0 ? 3 : n; };
  return [...groups].map(([title, list]) => ({ title, records: [...list].sort((a, b) => rank(a) - rank(b)), high: list.filter((r) => r.data.level === '높음').length })).sort((a, b) => b.high - a.high || b.records.length - a.records.length || a.title.localeCompare(b.title));
}
export const STATUS_COLUMNS = ['예정', '진행 중', '보류', '완료'];
/** 단계판의 칸. 아직 고르지 않은 기록은 맨 앞의 따로 둔 칸에 모아 빠지는 기록이 없게 한다. */
export function boardColumns(records: WorkRecord[], by?: string, columns: string[] = STATUS_COLUMNS, blank?: string): { name: string; value: string; records: WorkRecord[] }[] {
  const valueOf = (r: WorkRecord) => { const v = by ? String(r.data[by] ?? '') : r.status; return columns.includes(v) ? v : ''; };
  const none = records.filter((r) => !valueOf(r));
  return [
    ...(blank || none.length ? [{ name: blank ?? '정하지 않음', value: '', records: none }] : []),
    ...columns.map((name) => ({ name, value: name, records: records.filter((r) => valueOf(r) === name) })).filter((c) => by || c.name !== '보류' || c.records.length),
  ];
}
