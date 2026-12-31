// 매주·매달 되풀이되는 간단 할 일. 회차는 시작일에서 계산한다. 쉬는 날이어도 날짜를 옮기지 않는다.
import { addDays, addMonths, formatDay } from '@/lib/dates';
import type { Routine } from '@/lib/tasks';

export type Every = 'week' | 'month';
export type Repeat = { id: string; title: string; every: Every; start_on: string; ended_on: string | null };
export const REPEAT_KEY = /^repeat:([0-9a-f-]{36}):(\d{4}-\d{2}-\d{2})$/;
export const repeatKey = (id: string, day: string) => `repeat:${id}:${day}`;

const WEEK = '일월화수목금토';
export const weekdayOf = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();
/** '매주 목요일', '매달 25일' */
export const everyText = (every: Every, start: string) => (every === 'week' ? `매주 ${WEEK[weekdayOf(start)]}요일` : `매달 ${Number(start.slice(8))}일`);

const nth = (r: Pick<Repeat, 'every' | 'start_on'>, n: number) => (r.every === 'week' ? addDays(r.start_on, n * 7) : addMonths(r.start_on, n));
/** today까지 돌아온 마지막 회차의 순번. 아직 시작 전이면 -1. */
function lastIndex(r: Pick<Repeat, 'every' | 'start_on'>, today: string): number {
  if (today < r.start_on) return -1;
  if (r.every === 'week') return Math.floor((Date.parse(today) - Date.parse(r.start_on)) / 604_800_000);
  const months = (Number(today.slice(0, 4)) - Number(r.start_on.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(r.start_on.slice(5, 7));
  return nth(r, months) <= today ? months : months - 1;
}
/** 챙길 회차. 돌아온 것 가운데 마지막 것을 안 했으면 그것, 했으면 다음 것. 그 전에 놓친 것은 쌓지 않는다. */
export function currentDay(r: Repeat, today: string, handled: ReadonlySet<string | null>): string | undefined {
  const last = lastIndex(r, today);
  const alive = (day: string) => !r.ended_on || day < r.ended_on;
  if (last >= 0) { const day = nth(r, last); if (!handled.has(repeatKey(r.id, day))) return alive(day) ? day : undefined; }
  // 미리 체크한 회차는 건너뛴다.
  let next = last + 1;
  while (handled.has(repeatKey(r.id, nth(r, next)))) next += 1;
  return alive(nth(r, next)) ? nth(r, next) : undefined;
}
export const isTurn = (r: Repeat, day: string) => day >= r.start_on && nth(r, lastIndex(r, day)) === day;

export function repeatRoutines(repeats: Repeat[], today: string, handled: ReadonlySet<string | null>): Routine[] {
  return repeats.flatMap((r): Routine[] => {
    const day = currentDay(r, today, handled);
    if (!day) return [];
    return [{ key: repeatKey(r.id, day), title: r.title, guide: `${everyText(r.every, r.start_on)}마다 되풀이되는 간단 할 일입니다. 체크하면 다음 차례가 나옵니다. (${formatDay(day)} 것)`, risk: '보통', from: day, by: day, due: day, href: '/tasks/simple', label: '간단 할 일 보기', legal: false, simple: true }];
  });
}

/** '목요일마다 …', '매주 …', '매달 25일 …'처럼 적으면 반복과 첫 날짜를 알아낸다. */
export function readRepeat(title: string, today: string): { every: Every; day: string } | undefined {
  const week = title.match(/매주\s*([월화수목금토일])(?:요일)?|([월화수목금토일])요일\s*마다/);
  if (week) return { every: 'week', day: addDays(today, (WEEK.indexOf(week[1] ?? week[2]) - weekdayOf(today) + 7) % 7) };
  const month = title.match(/매[달월]\s*(말일|3[01]|[12]\d|0?[1-9](?=\s*일))/);
  if (month) {
    const at = (first: string) => (month[1] === '말일' ? addDays(addMonths(first, 1), -1) : addDays(first, Math.min(Number(month[1]), Number(addDays(addMonths(first, 1), -1).slice(8))) - 1));
    const first = `${today.slice(0, 7)}-01`;
    return { every: 'month', day: at(first) >= today ? at(first) : at(addMonths(first, 1)) };
  }
  if (/매주/.test(title)) return { every: 'week', day: today };
  if (/매[달월]/.test(title)) return { every: 'month', day: today };
}
