// 구글에 붙여 넣는 코드를 그대로 돌려 보는 가짜 캘린더. 진짜 구글에는 연결하지 않는다.
import { CALENDAR_SCRIPT } from '@/config/google-calendar-script';

type FakeEvent = { title: string; start: Date; end: Date; allDay: boolean; tags: Record<string, string>; note: string; color?: string; reminders: number[] };
export function fakeGoogle({ zone = 'Asia/Seoul', failAdd = false } = {}) {
  const calendars = new Map<string, { name: string; events: FakeEvent[] }>();
  const store: Record<string, string> = {};
  const wrap = (list: FakeEvent[], e: FakeEvent) => ({
    getTag: (k: string) => e.tags[k] ?? null, setTag: (k: string, v: string) => { e.tags[k] = v; }, setDescription: (v: string) => { e.note = v; },
    setColor: (v: string) => { e.color = v; }, removeAllReminders: () => { e.reminders = []; },
    addPopupReminder: (m: number) => { if (failAdd || m < 5 || m > 40320) throw new Error('reminder'); e.reminders.push(m); },
    deleteEvent: () => { list.splice(list.indexOf(e), 1); },
  });
  const open = (id: string) => {
    const c = calendars.get(id);
    if (!c) return null;
    const add = (title: string, start: Date, end: Date, allDay: boolean) => { const e = { title, start, end, allDay, tags: {}, note: '', reminders: [30] }; c.events.push(e); return wrap(c.events, e); };
    return {
      getId: () => id,
      getEvents: (from: Date, to: Date) => c.events.filter((e) => e.start < to && e.end > from).map((e) => wrap(c.events, e)),
      createEvent: (t: string, a: Date, z: Date) => add(t, a, z, false),
      createAllDayEvent: (t: string, a: Date, z?: Date) => add(t, a, z ?? new Date(a.getFullYear(), a.getMonth(), a.getDate() + 1), true),
    };
  };
  const CalendarApp = {
    EventColor: { RED: '11' }, getCalendarById: open,
    createCalendar: (name: string) => { const id = `c${calendars.size + 1}`; calendars.set(id, { name, events: [] }); return open(id); },
  };
  const out = (text: string) => ({ text, setMimeType() { return this; } });
  const doPost = new Function('CalendarApp', 'LockService', 'PropertiesService', 'ContentService', 'Session', `${CALENDAR_SCRIPT}\nreturn doPost;`)(
    CalendarApp, { getScriptLock: () => ({ tryLock: () => true, releaseLock() {} }) },
    { getScriptProperties: () => ({ getProperty: (k: string) => store[k] ?? null, setProperty: (k: string, v: string) => { store[k] = v; } }) },
    { MimeType: { JSON: 'json' }, createTextOutput: out }, { getScriptTimeZone: () => zone },
  ) as (e: object) => { text: string };
  return { calendars, post: (body: string) => doPost({ postData: { contents: body } }).text, events: () => [...calendars.values()].at(-1)?.events ?? [] };
}
