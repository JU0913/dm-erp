import Link from 'next/link';
import { Fragment } from 'react';
import { td, th } from '@/components/ui/board';
import { Badge } from '@/components/ui/split-view';
import { CHECK_GROUPS } from '@/config/checks';
import { isBad, newCheckHref, type CheckRow } from '@/lib/checks';
import { workHref } from '@/lib/work';

export const leftText = (day: string, today: string) => { const n = Math.round((Date.parse(day) - Date.parse(today)) / 86_400_000); return n < 0 ? `D+${-n}` : n ? `D-${n}` : 'D-Day'; };
const none = <span className="text-stone-300">-</span>;

/** 점검·검사의 예정일, 실시일, 결과, 증빙, 차기 검사일. 어느 줄이든 누르면 그 항목을 바로 적을 수 있다. */
export function CheckTable({ rows, today, grouped = false, compact = false }: { rows: CheckRow[]; today: string; grouped?: boolean; /** 카드 안에서는 증빙 열을 뺀다. */ compact?: boolean }) {
  const line = (r: CheckRow) => {
    const same = r.title === r.label;
    const empty = !r.open && !r.last;
    return (
      <tr key={r.key} className="hover:bg-orange-50">
        <td className="align-middle"><Link href={r.href} title={same ? r.label : `${r.label} · ${r.title}`} className="flex min-h-8 flex-wrap items-baseline gap-x-2 px-3 py-1.5 sm:flex-nowrap lg:py-1"><span className="shrink-0 font-medium">{r.label}</span>{(!same || empty) && <span className={`min-w-0 truncate text-xs ${empty ? 'text-stone-400' : 'text-stone-500'}`}>{r.title}</span>}</Link></td>
        <td className={`${td} hidden !py-0.5 tabular-nums text-stone-600 md:table-cell`}>{r.planned ?? none}</td>
        <td className={`${td} hidden !py-0.5 tabular-nums text-stone-600 md:table-cell`}>{r.last ? <Link href={workHref(r.last)} className="hover:underline">{r.done}</Link> : none}</td>
        <td className={`${td} hidden !py-0.5 sm:table-cell`}>{r.result ? <span className={isBad(r) ? 'font-medium text-red-700' : 'text-stone-700'}>{r.result}</span> : none}</td>
        {!compact && <td className={`${td} hidden truncate !py-0.5 text-stone-600 lg:table-cell`}>{r.evidence ? <Link href={r.last ? workHref(r.last) : r.href} className="hover:underline">{r.evidence}</Link> : none}</td>}
        <td className={`${td} whitespace-nowrap !py-0.5 tabular-nums`}>{r.next ? <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><span className="text-stone-600">{r.next}</span><Badge>{leftText(r.next, today)}</Badge></span> : none}</td>
        <td className={`${td} whitespace-nowrap !py-0.5 text-right`}>{!r.hidden && <Link href={r.open ? r.href : newCheckHref(r.check)} className="inline-flex min-h-7 items-center rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium hover:border-orange-600 hover:text-orange-700">{r.open ? '실시 기록' : r.last ? '다음 예정' : '등록'}</Link>}</td>
      </tr>
    );
  };
  return (
    <table className="w-full table-fixed text-sm">
      <thead className="sticky top-0 z-[1] bg-stone-50"><tr>
        <th className={th}>점검·검사</th><th className={`${th} hidden w-28 md:table-cell`}>예정일</th><th className={`${th} hidden w-28 md:table-cell`}>실시일</th><th className={`${th} hidden w-24 sm:table-cell`}>결과</th>{!compact && <th className={`${th} hidden w-32 lg:table-cell`}>증빙</th>}<th className={`${th} w-28 sm:w-44`}>차기 검사일</th><th className={`${th} w-24`}><span className="sr-only">기록</span></th></tr></thead>
      <tbody className="divide-y divide-stone-100">
        {grouped ? CHECK_GROUPS.map((g, i) => { const mine = rows.filter((r) => r.group === g.key); return mine.length > 0 && <Fragment key={g.key}><tr><th colSpan={7} scope="rowgroup" className="bg-orange-50 px-3 py-1 text-left text-xs font-semibold text-orange-800">{i + 1}. {g.label}</th></tr>{mine.map(line)}</Fragment>; }) : rows.map(line)}
      </tbody>
    </table>
  );
}
