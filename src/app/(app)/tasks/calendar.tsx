import Link from 'next/link';
import { entriesOf, type CalendarDay, type Entry } from '@/lib/calendar';
import { addMonths } from '@/lib/dates';

const PATH = '/tasks';
const SHOWN = 3;
const TONE: Record<Entry['kind'], string> = { event: 'bg-sky-600 sm:bg-sky-100 sm:text-sky-900', task: 'bg-orange-500 sm:bg-orange-100 sm:text-orange-900', google: 'bg-emerald-600 sm:bg-emerald-100 sm:text-emerald-900' };
const arrow = 'inline-flex size-11 items-center justify-center rounded-xl border border-stone-300 bg-white hover:bg-stone-50';

/** 한 달 달력. 날짜를 누르면 그날 일정을 추가하고, 글자를 누르면 상세가 열린다. */
export function Calendar({ month, today, days, selected }: { month: string; today: string; days: CalendarDay[]; selected?: string }) {
  const [year, m] = month.split('-').map(Number);
  const move = (n: number) => `${PATH}?m=${addMonths(`${month}-01`, n).slice(0, 7)}`;
  return (
    <section aria-label="달력" className="rounded-2xl border border-stone-200 bg-white p-3 sm:p-5 fit:flex fit:h-full fit:flex-col fit:p-3">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={move(-1)} scroll={false} aria-label="지난달" className={arrow}>‹</Link>
          <h2 className="min-w-28 text-center text-lg font-semibold">{year}년 {m}월</h2>
          <Link href={move(1)} scroll={false} aria-label="다음 달" className={arrow}>›</Link>
          {!today.startsWith(month) && <Link href={PATH} scroll={false} className="inline-flex min-h-11 items-center px-2 text-sm font-medium text-orange-700 hover:underline">이번 달</Link>}
        </div>
        <p className="flex gap-3 text-xs text-stone-600">
          <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-sm bg-sky-600" />일정</span><span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-sm bg-orange-500" />할 일 마감</span>{days.some((d) => d.google.length > 0) && <span className="flex items-center gap-1.5"><i aria-hidden className="size-2.5 rounded-sm bg-emerald-600" />구글</span>}
        </p>
      </div>
      <div className="grid grid-cols-7 overflow-hidden rounded-xl border border-stone-200 text-xs fit:min-h-0 fit:flex-1 fit:auto-rows-[minmax(0,1fr)] fit:grid-rows-[auto]">
        {[...'일월화수목금토'].map((w, i) => <p key={w} className={`border-b border-stone-200 bg-stone-50 py-1.5 text-center font-medium ${i ? 'border-l' : 'text-red-700'} ${i === 6 ? 'text-sky-800' : ''}`}>{w}</p>)}
        {days.map((d, i) => {
          const { day, inMonth, holiday } = d;
          const entries = entriesOf(d).map((e) => ({ ...e, href: e.href.startsWith(`${PATH}?`) ? `${e.href}&m=${month}` : e.href }));
          return (
          <div key={day} className={`min-w-0 border-stone-200 p-1 sm:min-h-24 fit:min-h-0 fit:overflow-y-auto fit:[scrollbar-width:none] ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${inMonth ? '' : 'bg-stone-50'}`}>
            <Link href={`${PATH}?new=event&day=${day}&m=${month}`} scroll={false} aria-label={`${day} 일정 추가`}
              className={`inline-flex min-h-7 min-w-7 items-center justify-center rounded-full px-1 hover:bg-stone-100 ${day === today ? 'bg-orange-600 font-semibold text-white hover:bg-orange-700' : holiday || i % 7 === 0 ? 'text-red-700' : i % 7 === 6 ? 'text-sky-800' : 'text-stone-800'} ${inMonth ? '' : 'opacity-60'}`}>
              {Number(day.slice(8))}
            </Link>
            {holiday && <span className="block truncate px-1 text-red-700 sm:inline sm:px-0">{holiday}</span>}
            <ul className="mt-0.5 flex flex-wrap gap-0.5 sm:block sm:space-y-0.5">
              {entries.map((e, n) => (
                <li key={e.key} className={n >= SHOWN ? 'sm:hidden' : ''}>
                  <Link href={e.href} scroll={false} title={e.title} aria-current={e.key === selected ? 'true' : undefined}
                    className={`block size-2.5 overflow-hidden rounded-sm sm:size-auto sm:truncate sm:px-1.5 sm:py-0.5 ${TONE[e.kind]} ${e.key === selected ? 'ring-2 ring-orange-600' : ''}`}>
                    <span className="sr-only sm:not-sr-only sm:whitespace-nowrap">{e.time ? `${e.time} ` : ''}{e.title}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {entries.length > SHOWN && (
              <details className="hidden sm:block">
                <summary className="cursor-pointer px-1.5 py-0.5 text-stone-600">+{entries.length - SHOWN}건</summary>
                <ul className="space-y-1 px-1.5 pb-1">
                  {entries.slice(SHOWN).map((e) => <li key={e.key}><Link href={e.href} scroll={false} className="block break-words hover:underline">{e.title}</Link></li>)}
                </ul>
              </details>
            )}
          </div>
          );
        })}
      </div>
    </section>
  );
}
