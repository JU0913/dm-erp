import Link from 'next/link';
import { DDay, Notice, rowHeight } from '@/components/ui/blocks';
import { isEvent } from '@/lib/calendar';
import { shortDay } from '@/lib/dates';
import { screenOf } from '@/lib/office';
import { dday, itemHref, type Item } from '@/lib/tasks';

const head = 'h-10 whitespace-nowrap px-3 text-left text-[13px] font-medium text-stone-500';
/** 업무 목록. 처음에는 limit건만 보여주고 나머지는 전체 보기에서 본다. 좁은 카드에서는 업무와 남은 날만 남긴다. */
export function TaskList({ items, today, limit, empty = '', more, column }: { items: Item[]; today: string; limit: number; empty?: string; /** 맨 아래 전체 보기. 없으면 머리글 없이 줄만 보여준다. */ more?: string; /** 분류 대신 보여줄 칸. */ column?: { label: string; of: Record<string, string> } }) {
  if (!items.length) return <Notice>{empty}</Notice>;
  const rest = items.length - limit;
  return (
    <div className="@container px-2">
      <table className={`w-full table-fixed text-sm ${more ? '[&_tbody]:border-t [&_tbody]:border-stone-100' : 'mb-2'}`}>
        <colgroup><col /><col className="hidden w-36 @xl:table-column @4xl:w-56" /><col className="hidden w-20 @md:table-column" /><col className="hidden w-24 @md:table-column" /><col className="w-21" /></colgroup>
        <thead className={more ? '' : 'sr-only'}><tr><th className={head}>업무</th><th className={`${head} hidden @xl:table-cell`}>{column?.label ?? '분류'}</th><th className={`${head} hidden @md:table-cell`}>중요도</th><th className={`${head} hidden @md:table-cell`}>기한</th><th className={head}><span className="sr-only">남은 날</span></th></tr></thead>
        <tbody className="divide-y divide-stone-100">
          {items.slice(0, limit).map((item) => {
            const [event, screen] = [isEvent(item), screenOf(item)];
            const day = event ? item.from! : item.by;
            return (
              <tr key={item.ref} className={`${rowHeight} hover:bg-orange-50`}>
                <td className="p-0"><Link href={itemHref(item)} title={`${item.title} (${event ? day : `${day}까지`})`} className="block truncate px-3 py-3 font-medium">{item.title}</Link></td>
                <td className="hidden truncate px-3 text-[13px] text-stone-600 @xl:table-cell">{column ? column.of[item.ref] : screen?.label ?? (event ? '일정' : '할 일')}</td>
                <td className={`hidden px-3 text-[13px] @md:table-cell ${!event && item.risk === '높음' ? 'font-semibold text-red-700' : 'text-stone-600'}`}>{event ? '-' : item.risk}</td>
                <td className="hidden whitespace-nowrap px-3 text-[13px] tabular-nums text-stone-600 @md:table-cell">{shortDay(day)}</td>
                <td className="px-3 text-right"><DDay text={dday(item, today)} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {more && <div className="flex min-h-12 items-center justify-between gap-3 border-t border-stone-100 px-3 text-[13px] text-stone-500"><span>{rest > 0 ? `${rest}건 더 있습니다` : `모두 ${items.length}건`}</span><Link href={more} className="inline-flex min-h-10 items-center font-medium text-orange-700 hover:underline">전체 보기</Link></div>}
    </div>
  );
}
