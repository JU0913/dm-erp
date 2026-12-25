// 할 일과 일정을 구글 캘린더로 보낼 모양으로 바꾼다. 직원 이름과 민감한 업무의 제목은 내보내지 않는다.
import { accidentId } from '@/lib/accidents';
import { findRegister } from '@/config/registers';
import { residentNos } from '@/lib/doc-engine/input';
import { addDays, addMonths, formatDay } from '@/lib/dates';
import { byDday, type Board, type Item } from '@/lib/tasks';

export type CalendarEvent = {
  /** 날짜와 제목이 같으면 같은 일정이다. 날짜가 바뀌면 옛것을 지우고 새로 넣는다. */
  key: string; title: string; day: string;
  /** 여러 날 일정의 끝나는 다음 날. */
  end?: string; time?: string; note: string; high: boolean;
  /** 몇 분 전에 알릴지. */
  remind: number[];
};
const URL_RULE = /^https:\/\/script\.google\.com\/(a\/macros\/[a-z0-9.-]+|macros)\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
export const scriptUrl = (value: string): string | undefined => (URL_RULE.test(value.trim()) ? value.trim() : undefined);
export const MONTHS = 12;
export const sendUntil = (today: string) => addMonths(today, MONTHS);

// 하루 종일 일정은 그날 0시가 기준이라, 15시간 전이 전날 오전 9시다.
const DAY = 1440;
const DAY_BEFORE = 15 * 60;
const WEEK_BEFORE = 6 * DAY + DAY_BEFORE;

/** 제목 칸에 사람이나 거래처 이름을 적는 관리대장. 민감 영역(area)과 함께 메뉴 이름만 보낸다. */
const NAMED = new Set<string>(['shareholders', 'officers', 'env-manager', 'technicians', 'partners', 'customers', 'leads', 'sales']);
const hidden = (menu: string) => Boolean(findRegister(menu)?.area) || NAMED.has(menu);

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
/** 직접 적은 제목에서 직원 이름, 주민등록번호, 전화·계좌번호로 보이는 것을 가린다. */
export function cleanTitle(title: string, names: string[]): string {
  let text = title;
  for (const { index, length } of residentNos(text).reverse()) text = `${text.slice(0, index)}(번호)${text.slice(index + length)}`;
  text = text.replace(/\d{2,6}-\d{2,6}-\d{2,}/g, (s) => (/^20\d\d-\d\d-\d\d$/.test(s) ? s : '(번호)'));
  const people = names.map((n) => n.trim()).filter((n) => n.length >= 2).sort((a, b) => b.length - a.length);
  return people.length ? text.replace(new RegExp(people.map(escape).join('|'), 'g'), '직원') : text;
}

function titleOf(item: Item, names: string[]): string {
  if (item.menu && hidden(item.menu)) return `${findRegister(item.menu)?.label ?? '업무'} 기한`;
  // 산업재해도 민감 영역이라 무슨 서류인지 적지 않는다.
  if (accidentId(item.routine?.key ?? item.task?.source_key ?? '')) return '안전보건 서류 제출 기한';
  // 자동으로 나온 일은 가운뎃점 뒤에 직원 이름이나 사고 날짜가 붙는다.
  const made = item.notice || item.routine || item.task?.source_key;
  return cleanTitle(made ? item.title.split(' · ')[0] : item.title, names).trim();
}

/** 오늘부터 1년 안의 할 일(마감일)과 일정. 같은 날의 같은 일은 하나로 묶는다. */
export function buildEvents(board: Board, today: string, names: string[]): CalendarEvent[] {
  const until = sendUntil(today);
  const groups = new Map<string, { item: Item; title: string; day: string; count: number }>();
  const items = [...board.overdue, ...board.now, ...board.soon, ...board.later].sort(byDday);
  for (const item of items) {
    const event = item.task?.kind === 'event';
    const day = event ? item.from! : item.by;
    if ((event ? item.by : day) < today || day >= until) continue;
    const title = titleOf(item, names);
    const id = [day, event ? item.by : '', event ? item.task!.at_time ?? '' : '', title].join('|');
    const same = groups.get(id);
    if (same) { same.count += 1; if (item.risk === '높음') same.item = item; } else groups.set(id, { item, title, day, count: 1 });
  }
  return [...groups].map(([id, { item, title, day, count }]) => {
    const name = count > 1 ? `${title} (${count}건)` : title;
    const high = item.risk === '높음';
    if (item.task?.kind === 'event') {
      const time = item.task.at_time?.slice(0, 5);
      return {
        key: `${id}|${count}`, title: name, day, high: false, note: '디엠 ERP에서 보낸 일정입니다.',
        ...(time ? { time } : item.by > day ? { end: addDays(item.by, 1) } : {}), remind: time ? [DAY, 60] : [DAY_BEFORE],
      };
    }
    return {
      key: `${id}|${count}|${item.from ?? ''}|${high ? 1 : 0}`, title: name, day, high, remind: [WEEK_BEFORE, DAY_BEFORE],
      note: `디엠 ERP의 할 일입니다. 이날이 마감입니다.${item.from && item.from < day ? `\n시작하는 날: ${formatDay(item.from)}` : ''}\n위험도: ${item.risk}`,
    };
  });
}
