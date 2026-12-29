// 할 일과 일정을 달력 한 장에 놓는다. 할 일은 마감일에, 일정은 걸친 날마다 보인다.
import { addDays } from '@/lib/dates';
import { googleHref, type GoogleEvent } from '@/lib/google-events';
import { itemHref, type Board, type Item } from '@/lib/tasks';

export type CalendarDay = { day: string; inMonth: boolean; holiday?: string; items: Item[]; google: GoogleEvent[] };
/** 달력의 한 줄. 구글 일정도 함께 놓는다. */
export type Entry = { key: string; title: string; href: string; time?: string; kind: 'event' | 'task' | 'google' };
export const isMonth = (value?: string): value is string => /^20\d\d-(0[1-9]|1[0-2])$/.test(value ?? '');
export const isEvent = (item: Item) => item.task?.kind === 'event';

/** 일요일부터 시작하는 달력. 앞뒤 달의 며칠도 함께 보여준다. */
export function calendarDays(month: string): string[] {
  const first = `${month}-01`;
  const from = addDays(first, -new Date(`${first}T00:00:00Z`).getUTCDay());
  const days: string[] = [];
  for (let day = from; days.length % 7 || day.slice(0, 7) <= month; day = addDays(day, 1)) days.push(day);
  return days;
}
export function buildCalendar(month: string, board: Board, holidays: { day: string; name: string }[], google: GoogleEvent[] = []): CalendarDay[] {
  const names = new Map(holidays.map((h) => [h.day, h.name]));
  const items = [board.past, board.overdue, board.now, board.soon, board.later].flat();
  const time = (i: Item) => (isEvent(i) ? i.task?.at_time ?? '00:00' : '99');
  return calendarDays(month).map((day) => {
    const list = items.filter((i) => (isEvent(i) ? i.from! <= day && day <= i.by : i.by === day)).sort((a, b) => time(a).localeCompare(time(b)) || a.title.localeCompare(b.title));
    // 구글과 ERP에 같은 제목으로 적어 둔 일은 ERP 것만 보인다.
    const others = google.filter((g) => g.day <= day && day <= g.last && !list.some((i) => i.title === g.title)).sort((a, b) => (a.time ?? '').localeCompare(b.time ?? '') || a.title.localeCompare(b.title));
    return { day, inMonth: day.startsWith(month), holiday: names.get(day), items: list, google: others };
  });
}
export function entriesOf({ day, items, google }: CalendarDay): Entry[] {
  return [
    ...items.map((i): Entry => ({ key: i.ref, title: i.title, href: itemHref(i), time: isEvent(i) && i.from === day ? i.task!.at_time?.slice(0, 5) : undefined, kind: isEvent(i) ? 'event' : 'task' })),
    ...google.map((g): Entry => ({ key: g.id, title: g.title, href: googleHref(g), time: g.day === day ? g.time ?? undefined : undefined, kind: 'google' })),
  ];
}
