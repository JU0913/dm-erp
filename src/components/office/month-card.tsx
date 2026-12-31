import Link from 'next/link';
import { Card, CardPart, Rows, type Row } from '@/components/ui/blocks';
import { entriesOf, isEvent, type CalendarDay } from '@/lib/calendar';
import { addMonths, formatDay } from '@/lib/dates';

const arrow = 'grid size-9 place-items-center rounded-xl text-lg hover:bg-stone-100';
const DOT = { event: 'bg-sky-600', task: 'bg-orange-500', google: 'bg-emerald-600' };
/** 홈의 일정 카드. 달력, 고른 날의 일정, 다가오는 일정을 한 카드에서 본다. */
export function MonthCard({ month, day, today, days, upcoming }: { month: string; day: string; today: string; days: CalendarDay[]; upcoming: Row[] }) {
  const chosen = days.find((d) => d.day === day);
  // 오늘 마감은 왼쪽 업무 목록에 있으니 여기서는 약속만 보여준다. 다른 날을 누르면 마감까지 다 나온다.
  const all = chosen ? entriesOf(chosen) : [];
  const items = day === today ? all.filter((i) => i.kind !== 'task') : all;
  const dues = all.length - items.length;
  const move = (n: number) => { const m = addMonths(`${month}-01`, n).slice(0, 7); return `/?m=${m}&day=${today.startsWith(m) ? today : `${m}-01`}`; };
  return (
    <Card title="일정" aside={
      <div className="-mr-2 flex shrink-0 items-center">
        <Link href={move(-1)} scroll={false} aria-label="지난달" className={arrow}>‹</Link>
        <p className="text-center text-sm font-semibold tabular-nums">{month.slice(0, 4)}년 {Number(month.slice(5))}월</p>
        <Link href={move(1)} scroll={false} aria-label="다음 달" className={arrow}>›</Link>
      </div>
    }>
      <div className="grid grid-cols-7 px-4 py-3 text-center" data-part="days">
        {[...'일월화수목금토'].map((w, i) => <span key={w} className={`pb-1 text-xs ${i === 0 ? 'text-red-700' : i === 6 ? 'text-sky-800' : 'text-stone-500'}`}>{w}</span>)}
        {days.map((d, i) => (
          <Link key={d.day} href={`/?m=${month}&day=${d.day}`} scroll={false} aria-current={d.day === day ? 'date' : undefined}
            aria-label={`${formatDay(d.day)}${d.holiday ? ` ${d.holiday}` : ''}${d.items.length + d.google.length ? ` ${d.items.length + d.google.length}건` : ''}`}
            className={`flex h-9 flex-col items-center justify-center rounded-xl hover:bg-stone-100 ${d.inMonth ? '' : 'opacity-40'} ${d.day === day ? 'bg-orange-50' : ''}`}>
            <span className={`grid size-6 place-items-center rounded-full text-[13px] tabular-nums ${d.day === today ? 'bg-orange-600 font-semibold text-white' : d.holiday || i % 7 === 0 ? 'text-red-700' : i % 7 === 6 ? 'text-sky-800' : ''}`}>{Number(d.day.slice(8))}</span>
            <span aria-hidden className="flex h-1.5 items-center gap-0.5">{d.items.some(isEvent) && <i className={`size-1 rounded-full ${DOT.event}`} />}{d.items.some((x) => !isEvent(x)) && <i className={`size-1 rounded-full ${DOT.task}`} />}{d.google.length > 0 && <i className={`size-1 rounded-full ${DOT.google}`} />}</span>
          </Link>
        ))}
      </div>
      <CardPart title={formatDay(day)} note={chosen?.holiday} more={{ href: `/tasks?new=event&day=${day}&m=${month}`, label: '일정 추가' }}>
        {items.length === 0 ? <p className="px-5 pb-4 text-sm text-stone-500">일정이 없습니다.{dues > 0 && ` 마감 ${dues}건은 업무 목록에 있습니다.`}</p> : (
          <ul className="thin-scroll max-h-32 overflow-y-auto px-5 pb-3 text-sm">
            {items.map((i) => <li key={i.key}><Link href={i.href} className="flex min-h-8 items-center gap-2.5 hover:underline"><i aria-hidden className={`size-1.5 shrink-0 rounded-full ${DOT[i.kind]}`} /><span className="truncate">{i.time ? `${i.time} ` : ''}{i.title}{i.kind === 'task' ? ' (마감)' : i.kind === 'google' ? ' (구글)' : ''}</span></Link></li>)}
          </ul>
        )}
      </CardPart>
      <CardPart title="다가오는 일정" note={upcoming.length ? undefined : '한 달 안에 없습니다'} more={{ href: '/tasks', label: '전체 보기' }}>{upcoming.length > 0 && <Rows items={upcoming} />}</CardPart>
    </Card>
  );
}
