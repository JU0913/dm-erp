// 할 일. 연차 사용촉진 기한은 근로기준법 제61조와 회사의 '2027 사용촉진 통지 기한표' 계산식을 따른다.
import { dayOfWeek, FIRST_YEAR, isExempt, isWorkday, type LeaveEmployee } from '@/lib/leave';

type Holidays = { has(day: string): boolean };

export type Notice = {
  key: string; employee_id: string; title: string; guide: string;
  /** 법정 기간. start가 없으면 마감만 있다. */
  start: string | null; due: string;
  /** 주말·공휴일을 피해 실제로 줄 날. 시작은 다음 평일, 마감은 앞 평일. */
  from: string | null; by: string;
};

export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** 엑셀 EDATE와 같다. 없는 날이면 그 달의 마지막 날. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

function workday(day: string, step: 1 | -1, holidays: Holidays): string {
  let at = day;
  while (!isWorkday(at, holidays)) at = addDays(at, step);
  return at;
}

export const formatDay = (day: string) => `${Number(day.slice(0, 4))}년 ${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일(${'일월화수목금토'[dayOfWeek(day)]})`;

const REPLY = '촉구서를 받고 10일 안에 사용 계획을 내지 않았거나 일부만 낸 직원에게, 회사가 쉬는 날짜를 정해 종이로 줍니다. 계획을 모두 냈으면 필요 없습니다.';
const PAPER = '종이로 직접 주고 수령 서명을 받습니다. 남은 일수를 정확히 적습니다.';

/** 직원 한 명의 연차 촉구·지정 통보 기한. 끝난 월차와 지난해 연차는 만들지 않는다. */
export function leaveNotices(e: LeaveEmployee, today: string, holidays: Holidays): Notice[] {
  if (isExempt(e)) return [];
  const make = (kind: string, title: string, start: string | null, due: string, guide: string): Notice => ({
    key: `leave:${kind}:${e.id}`, employee_id: e.id, title: `${title} · ${e.name}`, guide, start, due,
    from: start && workday(start, 1, holidays), by: workday(due, -1, holidays),
  });
  const list: Notice[] = [];

  const anniversary = addMonths(e.hired_on, 12);
  const end = addDays(anniversary, -1);
  if (end >= today && end >= '2026-12-22') {
    const [three, one] = [addMonths(anniversary, -3), addMonths(anniversary, -1)];
    const until = `월차는 ${formatDay(end)}까지 쓸 수 있습니다.`;
    list.push(
      make('monthly-1', '월차 1차 촉구서', three, addDays(three, 9), `그때까지 생긴 월차 중 안 쓴 일수가 대상입니다. ${PAPER} ${until}`),
      make('monthly-2', '월차 2차 지정 통보서', null, addDays(one, -1), `${REPLY} ${until}`),
      make('monthly-3', '월차 추가 촉구서', one, addDays(one, 4), `1차 촉구 뒤에 새로 생긴 월차가 대상입니다. ${PAPER} ${until}`),
      make('monthly-4', '월차 추가 지정 통보서', null, addDays(anniversary, -11), `${REPLY} ${until}`),
    );
  }

  const year = Math.max(FIRST_YEAR, Number(today.slice(0, 4)));
  if (e.hired_on < `${year}-01-01`) {
    list.push(
      make(`${year}-1`, `${year}년 연차 1차 촉구서`, `${year}-07-01`, `${year}-07-10`, `1월 1일에 생긴 연차 중 안 쓴 일수가 대상입니다. ${PAPER}`),
      make(`${year}-2`, `${year}년 연차 2차 지정 통보서`, null, `${year}-10-31`, REPLY),
    );
  }
  return list.filter((n) => !e.left_on || e.left_on >= n.due);
}

export type Task = {
  id: string; source_key: string | null; employee_id: string | null; title: string; start_on: string | null; due_on: string;
  status: 'open' | 'done' | 'skipped'; done_on: string | null; note: string;
};
export type Item = {
  /** 주소에 쓰는 값. 저장된 일은 id, 계산한 기한은 key. */
  ref: string; title: string; from: string | null; by: string; due: string; guide?: string; task?: Task; notice?: Notice;
};
export type Board = { overdue: Item[]; now: Item[]; soon: Item[]; later: Item[]; closed: Item[] };

const SOON_DAYS = 30;

/** 저장된 일과 계산한 기한을 합쳐 급한 순서로 나눈다. */
export function buildBoard(tasks: Task[], notices: Notice[], today: string): Board {
  const handled = new Set(tasks.map((t) => t.source_key));
  const items: Item[] = [
    ...tasks.map((task): Item => ({ ref: task.id, title: task.title, from: task.start_on, by: task.due_on, due: task.due_on, task })),
    ...notices.filter((n) => !handled.has(n.key)).map((notice): Item => ({ ref: notice.key, title: notice.title, from: notice.from, by: notice.by, due: notice.due, guide: notice.guide, notice })),
  ];
  const board: Board = { overdue: [], now: [], soon: [], later: [], closed: [] };
  for (const item of items) {
    if (item.task && item.task.status !== 'open') board.closed.push(item);
    else if (item.due < today) board.overdue.push(item);
    // 시작일이 없는 마감은 2주 전부터 지금 할 일로 본다.
    else if ((item.from ?? addDays(item.by, -14)) <= today) board.now.push(item);
    else if ((item.from ?? addDays(item.by, -14)) <= addDays(today, SOON_DAYS)) board.soon.push(item);
    else board.later.push(item);
  }
  const order = (a: Item, b: Item) => a.by.localeCompare(b.by) || a.title.localeCompare(b.title);
  for (const key of ['overdue', 'now', 'soon', 'later'] as const) board[key].sort(order);
  board.closed.sort((a, b) => b.task!.done_on!.localeCompare(a.task!.done_on!) || order(a, b));
  return board;
}
