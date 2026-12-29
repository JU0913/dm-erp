import 'server-only';
import { buildEvents, scriptUrl, sendUntil, type CalendarEvent } from '@/lib/google-calendar';
import { readBoard } from '@/lib/task-data';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
type Reply = { ok: true; added?: number; removed?: number; left?: number; version?: number; events?: unknown } | { ok: false; error: string };
export class CalendarError extends Error {}

/** 보낼 일정 목록. 화면에서 보여주는 것과 실제로 보내는 것이 같다. */
export async function readEvents(supabase: Client, today: string): Promise<CalendarEvent[]> {
  const [board, { data, error }] = await Promise.all([readBoard(supabase, today), supabase.from('employees').select('name')]);
  // 이름을 못 읽으면 가릴 수도 없으므로 보내지 않는다.
  if (error) throw new Error('직원을 읽지 못했습니다.');
  return buildEvents(board, today, data.map((e) => e.name));
}

async function post(url: string, body: object): Promise<Extract<Reply, { ok: true }>> {
  const target = process.env.ERP_CALENDAR_URL ?? scriptUrl(url);
  if (!target) throw new CalendarError('저장된 주소가 올바르지 않습니다. 연결을 지우고 다시 연결해 주세요.');
  let text: string;
  try {
    // 구글은 답을 다른 주소로 넘겨서 준다. fetch가 따라가서 읽는다.
    const response = await fetch(target, { method: 'POST', cache: 'no-store', signal: AbortSignal.timeout(120_000), headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) });
    text = await response.text();
  } catch { throw new CalendarError('구글에 연결하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'); }
  let reply: Reply;
  try { reply = JSON.parse(text) as Reply; } catch {
    throw new CalendarError("구글이 연결을 받아 주지 않았습니다. 배포할 때 '액세스 권한이 있는 사용자'를 '모든 사용자'로 골랐는지, '액세스 승인'까지 마쳤는지 확인해 주세요.");
  }
  if (reply.ok) return reply;
  if (reply.error === 'zone') throw new CalendarError("구글 코드의 시간대가 서울이 아닙니다. Apps Script 왼쪽의 톱니바퀴(프로젝트 설정)에서 시간대를 '(GMT+09:00) 서울'로 바꾸고 다시 눌러 주세요.");
  if (reply.error === 'busy') throw new CalendarError('앞서 보낸 것을 구글이 아직 처리하고 있습니다. 1분 뒤에 다시 눌러 주세요.');
  if (/too many|limit|quota/i.test(reply.error)) throw new CalendarError('구글이 하루에 받아 주는 양을 넘었습니다. 내일 다시 누르면 남은 것부터 이어서 보냅니다.');
  throw new CalendarError('구글 캘린더에 넣지 못했습니다. 잠시 뒤에 다시 눌러 주세요.');
}

/** 연결이 되는지 확인한다. 전용 캘린더도 이때 만들어진다. */
export const checkCalendar = (url: string) => post(url, { check: true });

/** 구글에 직접 넣은 일정을 읽는다. 구글의 일정은 바꾸지 않는다. */
export async function pullEvents(url: string, ask: { from: string; to: string; mine: boolean; skip: string[] }): Promise<unknown> {
  const reply = await post(url, { read: true, ...ask });
  if (!Array.isArray(reply.events)) throw new CalendarError('구글 일정을 읽지 못했습니다. 구글에 붙여 넣은 코드가 새 코드인지 확인해 주세요.');
  return reply.events;
}

const ROUNDS = 40;
/** 구글 코드가 한 번에 조금씩만 바꾸므로 남은 것이 없을 때까지 이어서 보낸다. */
export async function sendEvents(url: string, today: string, events: CalendarEvent[]): Promise<{ added: number; removed: number }> {
  const total = { added: 0, removed: 0 };
  for (let round = 0; round < ROUNDS; round += 1) {
    const reply = await post(url, { today, until: sendUntil(today), events });
    total.added += reply.added ?? 0;
    total.removed += reply.removed ?? 0;
    if (!reply.left) return total;
  }
  throw new CalendarError('일정이 많아 다 보내지 못했습니다. 한 번 더 누르면 남은 것부터 이어서 보냅니다.');
}
