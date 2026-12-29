// 구글 캘린더에서 읽어 온 일정. ERP 달력에 보여주기만 하고, 할 일이나 보내는 목록에는 섞지 않는다.
import { isDate } from '@/lib/company';
import { residentNos } from '@/lib/doc-engine/input';

export type GoogleEvent = { id: string; title: string; day: string; /** 마지막 날. 하루면 day와 같다. */ last: string; time: string | null; /** 기본 캘린더의 일정. 아니면 '디엠 ERP 일정'에 직접 넣은 것이다. */ mine: boolean };
export const MAX_EVENTS = 1500;

export const skipWords = (text: string): string[] => [...new Set(text.split(/[,\n]/).map((w) => w.trim()).filter(Boolean))];
export const isSkipped = (title: string, words: string[]) => words.some((w) => title.includes(w));

function maskResidentNo(value: string): string {
  let text = value;
  for (const { index, length } of residentNos(text).reverse()) text = `${text.slice(0, index)}(번호)${text.slice(index + length)}`;
  return text;
}
/** 밖에서 온 값이라 모양이 맞는 것만 받는다. */
export function readGoogleEvents(raw: unknown, words: string[] = []): GoogleEvent[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  return raw.slice(0, MAX_EVENTS).flatMap((x: Record<string, unknown> | null) => {
    if (!x || typeof x !== 'object') return [];
    const [day, last] = [String(x.day), String(x.last ?? x.day)];
    const title = maskResidentNo(String(x.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 300)) || '(제목 없음)';
    if (!isDate(day) || !isDate(last) || last < day || isSkipped(title, words)) return [];
    const time = typeof x.time === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(x.time) ? x.time : null;
    // 되풀이하는 일정은 구글 번호가 모두 같아 날짜를 붙인다.
    const id = `${String(x.id).slice(0, 200)}|${day}${time ? `|${time}` : ''}`;
    if (seen.has(id)) return [];
    seen.add(id);
    return [{ id, title, day, last, time, mine: x.mine === true }];
  });
}
export const googleDayUrl = (day: string) => `https://calendar.google.com/calendar/u/0/r/day/${day.split('-').map(Number).join('/')}`;
export const googleHref = (e: GoogleEvent) => `/tasks?g=${encodeURIComponent(e.id)}`;
