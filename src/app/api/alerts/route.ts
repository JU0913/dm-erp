// 머리글의 알림. 저장된 기록에서 계산한 기한만 알리고, 처리 근거를 남기면 사라진다.
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { isEvent } from '@/lib/calendar';
import { createClient } from '@/lib/supabase/server';
import { readBoard } from '@/lib/task-data';
import { itemHref, urgency } from '@/lib/tasks';
import { pickItems, screenOf } from '@/lib/office';

const SHOWN = 8;
export async function GET() {
  if ((await requireUser()).role !== 'admin') return Response.json({ count: 0, items: [] });
  const today = todayInSeoul();
  const board = await readBoard(await createClient(), today);
  const near = pickItems(board, 'week', today).filter((i) => (isEvent(i) ? i.from! <= today : /^(오늘|임박)/.test(urgency(i, today))));
  const items = [...board.overdue, ...near];
  return Response.json({
    count: items.length,
    items: items.slice(0, SHOWN).map((i) => ({ key: i.ref, title: i.title, sub: screenOf(i)?.label ?? (isEvent(i) ? '일정' : '할 일'), when: isEvent(i) ? '오늘 일정' : urgency(i, today), href: itemHref(i) })),
  }, { headers: { 'cache-control': 'private, no-store' } });
}
