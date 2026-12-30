// 홈과 현황판의 집계. 모두 저장된 기록에서 계산한다.
import { allMenuItems, findScreen, type Screen } from '@/config/menu';
import { addDays } from '@/lib/dates';
import { isEvent } from '@/lib/calendar';
import { urgency, type Board, type Item } from '@/lib/tasks';
import { isClosed, ofMenu, seoulDay, type WorkRecord } from '@/lib/work';
import type { RegisterKey } from '@/config/registers';

const screenAt = (href: string) => findScreen(href.split('?')[0]);
/** 할 일이 속한 화면. 관리대장, 연차, 교육, 산재, 연결한 화면 순서로 찾는다. */
export function screenOf(item: Item): Screen | undefined {
  if (item.menu) return allMenuItems.find((s) => s.id === item.menu);
  const key = item.notice?.key ?? item.routine?.key ?? item.task?.source_key ?? '';
  if (key.startsWith('leave:') || key.startsWith('confirm:')) return screenAt('/hr/leave');
  if (key.startsWith('leaving:') || key.startsWith('hire:')) return screenAt('/hr/papers');
  if (key.startsWith('training')) return screenAt('/training');
  if (key.startsWith('technician:')) return screenAt('/work/technicians');
  if (key.startsWith('accident:')) return screenAt('/safety/accidents');
  const link = item.routine?.href ?? item.task?.link;
  return link ? screenAt(link) : undefined;
}
export const deptOf = (item: Item) => screenOf(item)?.group?.id;
/** 법에서 정한 기한이 있는 일. */
export const isLegal = (item: Item, legalMenus: ReadonlySet<string>) => item.routine?.legal ?? Boolean(item.notice || item.routine?.recorded || /^(leaving:(insurance|pay)|hire:join):/.test(item.routine?.key ?? '') || (item.menu && legalMenus.has(item.menu)));

export const FILTERS = { today: '오늘 할 일', urgent: '긴급 업무', overdue: '기한 초과', week: '7일 안 일정·마감', open: '미완료 업무', done: '이번 달 완료' } as const;
export type FilterKey = keyof typeof FILTERS;
export const isFilter = (v?: string): v is FilterKey => Object.hasOwn(FILTERS, v ?? '');
/** 카드의 숫자와 눌러서 나오는 목록이 같은 함수에서 나온다. */
export function pickItems(board: Board, filter: FilterKey, today: string): Item[] {
  const live = [...board.overdue, ...board.now];
  switch (filter) {
    case 'today': return board.now.filter((i) => !isEvent(i) || i.from! <= today);
    case 'urgent': return live.filter((i) => !isEvent(i) && (i.risk === '높음' || /^(기한|오늘|임박)/.test(urgency(i, today))));
    case 'overdue': return board.overdue;
    case 'week': return [...board.now, ...board.soon, ...board.later].filter((i) => (isEvent(i) ? i.from! : i.by) <= addDays(today, 7)).sort((a, b) => (isEvent(a) ? a.from! : a.by).localeCompare(isEvent(b) ? b.from! : b.by));
    case 'open': return [...live, ...board.soon, ...board.later].filter((i) => !isEvent(i));
    case 'done': return board.closed.filter((i) => i.task!.status === 'done' && i.task!.done_on!.startsWith(today.slice(0, 7)));
  }
}
/** 이번 달 업무 완료율. 이번 달에 끝낸 일 ÷ (끝낸 일 + 이번 달까지 했어야 하는데 남은 일). */
export function monthRate(board: Board, records: WorkRecord[], today: string, dept?: string) {
  const month = today.slice(0, 7);
  const mine = (i: Item) => !dept || deptOf(i) === dept;
  const menus = new Set(allMenuItems.filter((s) => !dept || s.group?.id === dept).map((s) => s.id));
  const done = pickItems(board, 'done', today).filter(mine).length + records.filter((r) => r.status === '완료' && r.done_on?.startsWith(month) && menus.has(r.menu)).length;
  const left = pickItems(board, 'open', today).filter((i) => mine(i) && i.by.slice(0, 7) <= month).length;
  return { done, total: done + left, percent: done + left ? Math.round((done / (done + left)) * 100) : null };
}

/** 메뉴별 진행. 처리하고 끝내는 일만 센다. */
export function progressOfMenus(records: WorkRecord[], menus: RegisterKey[]) {
  const mine = ofMenu(records, ...menus).filter((r) => !['사용 중', '종료'].includes(r.status));
  const done = mine.filter(isClosed).length;
  return { done, total: mine.length, left: mine.length - done, percent: mine.length ? Math.round((done / mine.length) * 100) : 0 };
}
export type Recent = { key: string; title: string; label: string; day: string; href: string };
/** 최근에 끝낸 일. */
export function recentDone(board: Board, records: WorkRecord[], limit: number, dept?: string): Recent[] {
  const labels = new Map(allMenuItems.map((s) => [s.id, s]));
  return [
    ...records.filter((r) => r.status === '완료' && (!dept || labels.get(r.menu)?.group?.id === dept)).map((r) => ({ key: r.id, title: r.title, label: labels.get(r.menu)?.label ?? '', day: r.done_on!, href: `${labels.get(r.menu)?.href}?id=${r.id}` })),
    ...board.closed.filter((i) => i.task!.status === 'done' && (!dept || deptOf(i) === dept)).map((i) => ({ key: i.ref, title: i.title, label: screenOf(i)?.label ?? '할 일', day: i.task!.done_on!, href: `/tasks?id=${i.ref}` })),
  ].sort((a, b) => b.day.localeCompare(a.day)).slice(0, limit);
}
export const monthOf = (r: WorkRecord) => (typeof r.data.on === 'string' ? r.data.on : r.due_on ?? seoulDay(r.created_at)).slice(0, 7);
