import Link from 'next/link';
import { Empty, rowsBox, td, th } from '@/components/ui/board';
import { Badge } from '@/components/ui/split-view';
import { screenOf } from '@/lib/office';
import { itemHref, urgency, type Item } from '@/lib/tasks';

const cell = `${td} fit:py-0`;
/** 주요 업무 표. 좁은 카드에서는 업무와 상태만 남긴다. */
export function TaskTable({ items, today, empty, dept = false, base = 9 }: { items: Item[]; today: string; empty: string; dept?: boolean; /** 좁은 화면에서 보여줄 줄 수. */ base?: number }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <div className={rowsBox}><table className="w-full table-fixed text-sm">
      <thead className="bg-stone-50"><tr className="fit:h-9"><th className={`${th} hidden w-24 @lg:table-cell`}>중요도</th><th className={th}>업무명</th><th className={`${th} hidden w-40 @2xl:table-cell`}>{dept ? '분류' : '메뉴'}</th><th className={`${th} hidden w-28 @lg:table-cell`}>기한</th><th className={`${th} w-24`}>상태</th></tr></thead>
      <tbody className="fit-table divide-y divide-stone-100">
        {items.map((item, n) => {
          const screen = screenOf(item);
          return (
            <tr key={item.ref} className={`hover:bg-orange-50 fit:h-9 ${n >= base ? 'unfit:hidden' : ''}`}>
              <td className={`${cell} hidden @lg:table-cell`}><Badge>{item.task?.kind === 'event' ? '일정' : `위험 ${item.risk}`}</Badge></td>
              <td className="align-middle"><Link href={itemHref(item)} title={item.title} className="block px-3 py-2.5 font-medium fit:py-0"><span className="block truncate">{item.title}</span><span className="block text-xs font-normal tabular-nums text-stone-500 @lg:hidden fit:hidden">{item.task?.kind === 'event' ? item.from : `${item.by}까지`}</span></Link></td>
              <td className={`${cell} hidden truncate text-stone-600 @2xl:table-cell`}>{(dept ? screen?.group?.label : undefined) ?? screen?.label ?? '할 일'}</td>
              <td className={`${cell} hidden whitespace-nowrap tabular-nums text-stone-600 @lg:table-cell`}>{item.task?.kind === 'event' ? item.from : item.by}</td>
              <td className={cell}><Badge>{urgency(item, today)}</Badge></td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
  );
}
