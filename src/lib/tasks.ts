// 할 일. 연차 사용촉진 기한은 근로기준법 제61조와 회사의 '2027 사용촉진 통지 기한표' 계산식을 따른다.
import { addDays, addMonths, formatDay } from '@/lib/dates';
import { FIRST_YEAR, firstYearEnd, isExempt, isWorkday, type LeaveEmployee } from '@/lib/leave';

type Holidays = { has(day: string): boolean };

/** 늦었을 때의 피해. 높은 것부터. */
export const RISKS = ['높음', '보통', '낮음'] as const;
export type Risk = (typeof RISKS)[number];
export const RISK_GUIDE: Record<Risk, string> = {
  높음: '법 위반, 과태료, 큰돈 손실, 사람이 다칠 수 있는 일', 보통: '업무나 거래에 지장이 생기는 일', 낮음: '며칠 늦어도 괜찮은 일',
};

export type Notice = {
  risk: Risk;
  key: string; employee_id: string; title: string; guide: string;
  /** 법정 기간. start가 없으면 마감만 있다. */
  start: string | null; due: string;
  /** 줄 날과, 아무리 늦어도 주어야 하는 날. 주말·공휴일이면 줄 날은 다음 평일, 마감은 앞 평일. */
  from: string; by: string;
  /** 안 쓴 일수와 그중 쓸 날짜가 정해진 일수. 계산할 수 없으면 없다. */
  days?: { unused: number; fixed: number };
  /** 이 통지가 다루는 연차를 풀어 쓴 말. */
  target?: string;
  /** 2026년에 쓴 월차를 적어야 일수를 계산할 수 있다. */
  needsPrior?: boolean;
};

export function workday(day: string, step: 1 | -1, holidays: Holidays): string {
  let at = day;
  while (!isWorkday(at, holidays)) at = addDays(at, step);
  return at;
}

/** 촉구를 받고 사용 계획을 낼 수 있는 기간(근로기준법 제61조). */
export const REPLY_DAYS = 10;
export function designationDay(received: string, by: string, holidays: Holidays): string {
  const day = workday(addDays(received, REPLY_DAYS + 1), 1, holidays);
  return day > by ? by : day;
}

const REPLY = '촉구서를 받고 10일 안에 사용 계획을 내지 않았거나 일부만 낸 직원에게, 회사가 쉬는 날짜를 정해 종이로 줍니다. 계획을 모두 냈으면 필요 없습니다.';
const PAPER = '종이로 직접 주고 수령 서명을 받습니다. 남은 일수를 정확히 적습니다.';

/** 직원 한 명의 연차 촉구·지정 통보 기한. 끝난 월차와 지난해 연차는 만들지 않는다. */
export function leaveNotices(e: LeaveEmployee, today: string, holidays: Holidays): Notice[] {
  if (isExempt(e)) return [];
  const list: Notice[] = [];
  const make = (kind: string, title: string, start: string | null, due: string, guide: string): Notice => {
    const by = workday(due, -1, holidays);
    return { key: `leave:${kind}:${e.id}`, employee_id: e.id, title: `${title} · ${e.name}`, risk: '높음', guide, start, due, from: start ? workday(start, 1, holidays) : by, by };
  };
  /** 지정 통보서는 1차를 준 날부터 회신 기한이 지난 다음 평일에 준다. */
  const pair = (first: Notice, second: Notice) => list.push(first, { ...second, from: designationDay(first.from, second.by, holidays) });

  const anniversary = addMonths(e.hired_on, 12);
  const end = firstYearEnd(e.hired_on);
  if (end >= today && end >= '2026-12-22') {
    const [three, one] = [addMonths(anniversary, -3), addMonths(anniversary, -1)];
    const until = `월차는 ${formatDay(end)}까지 쓸 수 있습니다.`;
    pair(
      make('monthly-1', '월차 1차 촉구서', three, addDays(three, 9), `그때까지 생긴 월차 중 안 쓴 일수가 대상입니다. ${PAPER} ${until}`),
      make('monthly-2', '월차 2차 지정 통보서', null, addDays(one, -1), `${REPLY} ${until}`),
    );
    pair(
      make('monthly-3', '월차 추가 촉구서', one, addDays(one, 4), `1차 촉구 뒤에 새로 생긴 월차가 대상입니다. ${PAPER} ${until}`),
      make('monthly-4', '월차 추가 지정 통보서', null, addDays(anniversary, -11), `${REPLY} ${until}`),
    );
  }

  const year = Math.max(FIRST_YEAR, Number(today.slice(0, 4)));
  if (e.hired_on < `${year}-01-01`) {
    pair(
      make(`${year}-1`, `${year}년 연차 1차 촉구서`, `${year}-07-01`, `${year}-07-10`, `1월 1일에 생긴 연차 중 안 쓴 일수가 대상입니다. ${PAPER}`),
      make(`${year}-2`, `${year}년 연차 2차 지정 통보서`, null, `${year}-10-31`, REPLY),
    );
  }
  return list.filter((n) => !e.left_on || e.left_on >= n.due);
}

/** 되풀이되는 일. 처리하면 key로 기록이 남아 다시 나오지 않는다. */
export type Routine = {
  key: string; title: string; guide: string; risk: Risk; from: string; by: string; due: string; href: string; label: string;
  /** 해당 화면에 기록하면 저절로 처리되는 일. 할 일에서는 '필요 없음'만 적을 수 있다. */
  recorded?: boolean;
  /** 무엇을 적으면 사라지는지. '…하면'으로 끝나는 말. */
  clears?: string;
  /** 법정업무 기한에 보여줄지. 정하지 않으면 recorded를 따른다. */
  legal?: boolean;
  /** 속한 메뉴. 정하지 않으면 href로 찾는다. */
  menu?: string;
  /** 홈의 '간단 할 일'에서 체크로 끝내는 일. */
  simple?: boolean;
};
const CONFIRM_DUE_DAY = 5;
/** 이 달부터 서명을 챙긴다. 2026년 기록은 엑셀에 있다. */
const LEDGER_FROM = '2026-12-01';
const CONFIRM_KEY = /^confirm:(\d{4}-(?:0[1-9]|1[0-2]))$/;
/** 'confirm:2027-01'에서 '2027-01'을 꺼낸다. */
export const confirmMonth = (key: string) => key.match(CONFIRM_KEY)?.[1];

/** 월별 연차대장(확인서) 서명. 그 달의 마지막 평일에 시작해 다음 달 5일(쉬는 날이면 앞 평일)까지. 최근 1년과 다음 달치까지만 만든다. */
export function monthlyConfirms(today: string, holidays: Holidays): Routine[] {
  const thisMonth = `${today.slice(0, 7)}-01`;
  return Array.from({ length: 14 }, (_, i) => addMonths(thisMonth, i - 12)).filter((first) => first >= LEDGER_FROM).map((first) => {
    const next = addMonths(first, 1);
    const due = addDays(next, CONFIRM_DUE_DAY - 1);
    const by = workday(due, -1, holidays);
    const from = workday(addDays(next, -1), -1, holidays);
    const month = first.slice(0, 7);
    const excel = first < `${FIRST_YEAR}-01-01`;
    return {
      key: `confirm:${month}`, title: `${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월 연차대장(확인서) 서명 받기`, risk: '보통', from: from > by ? by : from, by, due, href: excel ? '/hr/links' : `/documents/new?leave=${month}`, label: excel ? '연차 파일 열기' : '확인서 만들기',
      guide: excel ? '2026년 근태는 ERP에 없습니다. 쓰던 엑셀 연차대장을 인쇄해 직원마다 확인하고 서명을 받으세요.' : '월별 기록이 실제와 맞는지 확인하고 확인서를 만들어 전 직원 서명을 받습니다. 확인일은 발행일로 찍히니 서명받는 날에 발행하세요.',
    };
  });
}

export type Task = {
  id: string; source_key: string | null; employee_id: string | null; title: string; start_on: string | null; due_on: string;
  status: 'open' | 'done' | 'skipped'; done_on: string | null; note: string; link: string | null;
  reply: 'full' | 'partial' | 'none' | null; risk: Risk;
  /** 일정은 처리하지 않고 날이 지나면 끝난다. */
  kind: 'task' | 'event'; at_time: string | null;
  /** 날짜와 내용만 적고 체크로 끝내는 일. */
  simple?: boolean;
};
export type Item = {
  /** 주소에 쓰는 값. 저장된 일은 id, 계산한 기한은 key. */
  ref: string; title: string; risk: Risk; from: string | null; by: string; due: string; guide?: string; task?: Task; notice?: Notice; routine?: Routine;
  /** 관리대장의 일은 그 기록으로 바로 간다. */
  href?: string; menu?: string; simple?: boolean;
};
export const itemHref = (item: Item) => item.href ?? `/tasks?id=${encodeURIComponent(item.ref)}`;
export type Board = { overdue: Item[]; now: Item[]; soon: Item[]; later: Item[]; closed: Item[]; /** 지나간 일정. 달력에만 보인다. */ past: Item[] };

const SOON_DAYS = 30;
const startOf = (item: Item) => item.from ?? addDays(item.by, -14);

/** 모든 일에 시작일과 마감일을 함께 보여준다. */
export function whenText({ notice, task, from, by }: Item): string {
  if (task?.kind === 'event') return `${formatDay(from!)}${from === by ? '' : ` ~ ${formatDay(by)}`}${task.at_time ? ` ${task.at_time.slice(0, 5)}` : ''}`;
  if (notice && /r:/.test(notice.key)) return `회신 기한 ${formatDay(by)}`;
  return from ? `${formatDay(from)} 시작 · ${formatDay(by)} 마감` : `${formatDay(by)} 마감`;
}

const URGENT_DAYS = 3;
const daysLeft = (by: string, today: string) => Math.round((Date.parse(by) - Date.parse(today)) / 86_400_000);

/** 마감까지 남은 날. 3일 안이면 '마감 임박'으로 강조한다. */
export function urgency({ task, from, by, due }: Item, today: string): string {
  if (task?.kind === 'event') return from! <= today ? '오늘' : `D-${daysLeft(from!, today)}`;
  if (due < today) return '기한 지남';
  if (by <= today) return '오늘 마감';
  const left = daysLeft(by, today);
  return left <= URGENT_DAYS ? `임박 D-${left}` : `D-${left}`;
}

/** D-Day 순서. 같은 날이면 위험도가 높은 것부터. */
export const byDday = (a: Item, b: Item) => {
  const day = (i: Item) => (i.task?.kind === 'event' ? i.from! : i.by);
  return day(a).localeCompare(day(b)) || RISKS.indexOf(a.risk) - RISKS.indexOf(b.risk);
};

/** 표에 적는 D-Day. 지난 일은 D+로 센다. */
export function dday({ task, from, by, due }: Item, today: string): string {
  const left = task?.kind === 'event' ? daysLeft(from!, today) : due < today ? daysLeft(due, today) : daysLeft(by, today);
  if (task?.kind === 'event' || due >= today) return left > 0 ? `D-${left}` : 'D-Day';
  return `D+${-left}`;
}

/**
 * 저장된 일과 계산한 기한을 합쳐 우선순위로 나눈다.
 * 시작한 일은 3일 안에 마감인 것 → 위험도 높은 것 → 마감이 가까운 것 순서. 아직인 일은 시작이 가까운 순서.
 */
export function buildBoard(tasks: Task[], notices: Notice[], today: string, routines: Routine[] = [], extra: Item[] = []): Board {
  const handled = new Set(tasks.map((t) => t.source_key));
  const items: Item[] = [
    ...tasks.map((task): Item => ({ ref: task.id, title: task.title, risk: task.risk, from: task.start_on, by: task.due_on, due: task.due_on, task, simple: task.simple })),
    ...notices.filter((n) => !handled.has(n.key)).map((notice): Item => ({ ref: notice.key, title: notice.title, risk: notice.risk, from: notice.from, by: notice.by, due: notice.due, guide: notice.guide, notice })),
    ...routines.filter((r) => !handled.has(r.key)).map((routine): Item => ({ ...routine, ref: routine.key, href: undefined, routine })),
    ...extra,
  ];
  const board: Board = { overdue: [], now: [], soon: [], later: [], closed: [], past: [] };
  for (const item of items) {
    if (item.task && item.task.status !== 'open') board.closed.push(item);
    else if (item.due < today) (item.task?.kind === 'event' ? board.past : board.overdue).push(item);
    // 시작일이 없는 일은 기한 2주 전부터 지금 할 일로 본다.
    else if (startOf(item) <= today) board.now.push(item);
    else if (startOf(item) <= addDays(today, SOON_DAYS)) board.soon.push(item);
    else board.later.push(item);
  }
  const order = (a: Item, b: Item) => a.by.localeCompare(b.by) || a.title.localeCompare(b.title);
  const byRisk = (a: Item, b: Item) => RISKS.indexOf(a.risk) - RISKS.indexOf(b.risk) || order(a, b);
  const later = (item: Item) => Number(daysLeft(item.by, today) > URGENT_DAYS);
  board.overdue.sort(byRisk);
  board.now.sort((a, b) => later(a) - later(b) || byRisk(a, b));
  for (const key of ['soon', 'later'] as const) board[key].sort((a, b) => startOf(a).localeCompare(startOf(b)) || byRisk(a, b));
  board.closed.sort((a, b) => b.task!.done_on!.localeCompare(a.task!.done_on!) || order(a, b));
  return board;
}
