import Link from 'next/link';
import { Panel } from '@/components/ui/board';
import { entriesOf, isEvent, type CalendarDay } from '@/lib/calendar';
import { addMonths, formatDay } from '@/lib/dates';

const arrow = 'grid size-9 place-items-center rounded-xl hover:bg-stone-100';
/** 홈 오른쪽의 작은 달력. 날짜를 누르면 아래에 그날의 일정과 마감이 나온다. */
export function MonthCard({ month, day, today, days, className }: { month: string; day: string; today: string; days: CalendarDay[]; className?: string }) {
  const chosen = days.find((d) => d.day === day);
  const items = chosen ? entriesOf(chosen) : [];
  const holiday = chosen?.holiday;
  const move = (n: number) => { const m = addMonths(`${month}-01`, n).slice(0, 7); return `/?m=${m}&day=${today.startsWith(m) ? today : `${m}-01`}`; };
  return (
    <Panel title="예정된 일정" className={className} aside={
      <div className="-mr-2 flex shrink-0 items-center">
        <Link href={move(-1)} scroll={false} aria-label="지난달" className={arrow}>‹</Link>
        <p className="text-center text-sm font-semibold">{month.slice(0, 4)}년 {Number(month.slice(5))}월</p>
        <Link href={move(1)} scroll={false} aria-label="다음 달" className={arrow}>›</Link>
      </div>
    }>
      <div className="px-3 pb-3 pt-1 fit:flex fit:pb-2 fit:h-full fit:flex-col tall:h-auto">
        <div className="grid grid-cols-7 text-center text-xs fit:min-h-0 fit:flex-[3] fit:auto-rows-[minmax(1.25rem,1fr)] fit:grid-rows-[auto] tall:flex-none tall:auto-rows-[2rem]" data-part="days">
          {[...'일월화수목금토'].map((w, i) => <span key={w} className={`py-1 fit:py-0.5 ${i === 0 ? 'text-red-700' : i === 6 ? 'text-sky-800' : 'text-stone-500'}`}>{w}</span>)}
          {days.map((d, i) => (
            <Link key={d.day} href={`/?m=${month}&day=${d.day}`} scroll={false} aria-current={d.day === day ? 'date' : undefined}
              aria-label={`${formatDay(d.day)}${d.holiday ? ` ${d.holiday}` : ''}${d.items.length + d.google.length ? ` ${d.items.length + d.google.length}건` : ''}`}
              className={`flex h-10 flex-col items-center rounded-xl pt-0.5 hover:bg-stone-100 fit:h-auto fit:justify-center fit:pt-0 ${d.inMonth ? '' : 'opacity-40'} ${d.day === day ? 'bg-orange-50' : ''}`}>
              <span className={`grid size-6 place-items-center rounded-full text-[13px] tabular-nums fit:size-5 fit:[@media(max-height:44rem)]:size-4 fit:[@media(max-height:44rem)]:text-xs ${d.day === today ? 'bg-orange-600 font-semibold text-white' : d.holiday || i % 7 === 0 ? 'text-red-700' : i % 7 === 6 ? 'text-sky-800' : ''}`}>{Number(d.day.slice(8))}</span>
              <span aria-hidden className="mt-0.5 flex h-1.5 gap-0.5 fit:mt-0 fit:h-1">{d.items.some(isEvent) && <i className="size-1.5 rounded-full bg-sky-600 fit:size-1" />}{d.items.some((x) => !isEvent(x)) && <i className="size-1.5 rounded-full bg-orange-500 fit:size-1" />}{d.google.length > 0 && <i className="size-1.5 rounded-full bg-emerald-600 fit:size-1" />}</span>
            </Link>
          ))}
        </div>
        <div className="mt-2 rounded-xl bg-stone-50 px-3 py-2 fit:mt-1 fit:flex fit:min-h-[3.25rem] fit:flex-1 fit:flex-col fit:py-0.5 tall:flex-none">
          <div className="flex shrink-0 items-center justify-between gap-2 text-sm"><p className="font-semibold">{formatDay(day)}{holiday && <span className="ml-1.5 font-normal text-red-700">{holiday}</span>}</p>
            <Link href={`/tasks?new=event&day=${day}&m=${month}`} className="inline-flex min-h-9 items-center text-xs font-medium text-orange-700 hover:underline fit:min-h-6">일정 추가</Link></div>
          {items.length === 0 ? <p className="pb-1 text-sm text-stone-500">일정이 없습니다.</p> : (
            <ul className="thin-scroll max-h-40 space-y-0.5 overflow-y-auto text-sm fit:max-h-none fit:min-h-0 fit:flex-1 fit:space-y-0 tall:max-h-24 tall:flex-none">
              {items.map((i) => <li key={i.key}><Link href={i.href} className="flex min-h-8 items-center gap-2 hover:underline fit:min-h-6"><i aria-hidden className={`size-1.5 shrink-0 rounded-full ${i.kind === 'event' ? 'bg-sky-600' : i.kind === 'task' ? 'bg-orange-500' : 'bg-emerald-600'}`} /><span className="truncate">{i.time ? `${i.time} ` : ''}{i.title}{i.kind === 'task' ? ' (마감)' : i.kind === 'google' ? ' (구글)' : ''}</span></Link></li>)}
            </ul>
          )}
        </div>
      </div>
    </Panel>
  );
}
