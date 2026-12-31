import type { Board, Item } from '@/lib/tasks';
import { itemHref } from '@/lib/tasks';
import type { SimpleItem } from '@/components/office/simple-tasks';

const row = (i: Item, done: boolean): SimpleItem => ({ ref: i.ref, title: i.title, day: i.due, done, repeat: Boolean(i.routine || i.task?.source_key), href: itemHref(i) });
/** 할 것은 날짜순, 끝낸 것은 최근 순. */
export const simpleOpen = (b: Board): SimpleItem[] => [...b.overdue, ...b.now, ...b.soon, ...b.later].filter((i) => i.simple).map((i) => row(i, false)).sort((a, b2) => a.day.localeCompare(b2.day) || a.title.localeCompare(b2.title));
export const simpleDone = (b: Board, from = ''): (SimpleItem & { done_on: string })[] => b.closed.filter((i) => i.simple && i.task!.status === 'done' && i.task!.done_on! >= from).map((i) => ({ ...row(i, true), done_on: i.task!.done_on! }));
