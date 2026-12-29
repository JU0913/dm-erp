import 'server-only';
import { createHash } from 'node:crypto';
import { addMonths } from '@/lib/dates';
import { sendUntil } from '@/lib/google-calendar';
import { CalendarError, checkCalendar, pullEvents, readEvents, sendEvents } from '@/lib/google-calendar-send';
import { readGoogleEvents, skipWords, type GoogleEvent } from '@/lib/google-events';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
export type SyncRow = { version: number; events: GoogleEvent[]; sent_at: string | null; sent_count: number; sent_hash: string; pulled_at: string | null; error: string };
const FIELDS = 'version, events, sent_at, sent_count, sent_hash, pulled_at, error';
/** 가져오기가 되는 코드의 판. */
export const PULL_VERSION = 2;
const PULL_EVERY = 4 * 60_000;
const BUSY = 3 * 60_000;
const REST = 10 * 60_000;
const after = (ms: number) => new Date(Date.now() + ms).toISOString();

/** 달력에 보여줄 구글 일정. 연결한 본인에게만 나온다(RLS). */
export async function readGoogle(supabase: Client): Promise<GoogleEvent[]> {
  const { data, error } = await supabase.from('calendar_sync').select('events').is('deleted_at', null);
  if (error) throw new Error('구글 일정을 읽지 못했습니다.');
  return data.flatMap((r) => r.events as GoogleEvent[]);
}
export async function readSync(supabase: Client, linkId: string): Promise<SyncRow | null> {
  const { data, error } = await supabase.from('calendar_sync').select(FIELDS).eq('link_id', linkId).is('deleted_at', null).maybeSingle();
  if (error) throw new Error('맞춘 기록을 읽지 못했습니다.');
  return data as SyncRow | null;
}

const same = (a: GoogleEvent[], b: GoogleEvent[]) => {
  const text = (list: GoogleEvent[]) => JSON.stringify(list.map((e) => [e.id, e.title, e.last, e.mine]));
  return text(a) === text(b);
};

/**
 * ERP의 할 일을 보내고 구글 일정을 가져온다. 바뀐 것이 없으면 구글에 묻지 않는다.
 * force는 사람이 단추를 눌렀을 때. 자동은 켜 두었을 때만 돌고, 실패하면 10분 쉰다.
 */
export async function syncCalendar(supabase: Client, userId: string, today: string, force = false): Promise<{ changed: boolean; added: number; removed: number; pulled: number | null }> {
  const none = { changed: false, added: 0, removed: 0, pulled: null };
  const { data: link } = await supabase.from('calendar_links').select('id, url, auto, mine, skip, created_by').is('deleted_at', null).maybeSingle();
  if (!link || link.created_by !== userId || (!force && !link.auto)) return none;
  let row = await readSync(supabase, link.id);
  if (!row) {
    // 창 두 개가 함께 만들면 하나는 실패한다. 그래도 아래에서 다시 읽는다.
    await supabase.from('calendar_sync').insert({ link_id: link.id });
    row = await readSync(supabase, link.id);
    if (!row) return none;
  }
  const save = (values: object) => supabase.from('calendar_sync').update(values).eq('link_id', link.id);
  const claim = save({ next_at: after(BUSY) });
  const { data: mineNow } = await (force ? claim : claim.lte('next_at', new Date().toISOString())).select('id');
  if (!mineNow?.length) return none;
  try {
    const version = force || row.version < 1 ? (await checkCalendar(link.url)).version ?? 1 : row.version;
    const list = await readEvents(supabase, today);
    const hash = createHash('sha256').update(JSON.stringify([today, list])).digest('hex');
    const result = { changed: false, added: 0, removed: 0, pulled: null as number | null };
    const values: Partial<SyncRow> & { next_at: string } = { version, error: '', next_at: after(0) };
    if (force || hash !== row.sent_hash) {
      Object.assign(result, await sendEvents(link.url, today, list));
      Object.assign(values, { sent_hash: hash, sent_count: list.length, sent_at: after(0) });
    }
    if (version >= PULL_VERSION && (force || !row.pulled_at || Date.now() - Date.parse(row.pulled_at) > PULL_EVERY)) {
      const words = skipWords(link.skip);
      const events = readGoogleEvents(await pullEvents(link.url, { from: addMonths(`${today.slice(0, 7)}-01`, -6), to: sendUntil(today), mine: link.mine, skip: words }), words);
      result.changed = !same(row.events, events);
      result.pulled = events.length;
      Object.assign(values, { events, pulled_at: after(0) });
    }
    if ((await save(values)).error) throw new Error('맞춘 결과를 저장하지 못했습니다.');
    return result;
  } catch (error) {
    const message = error instanceof CalendarError ? error.message : '구글 캘린더와 맞추지 못했습니다.';
    await save({ next_at: after(force ? 0 : REST), error: message });
    if (force || !(error instanceof CalendarError)) throw error;
    return none;
  }
}
