import Link from 'next/link';
import { Empty, rowsBox, td, th } from '@/components/ui/board';
import { Badge } from '@/components/ui/split-view';
import { isEvent } from '@/lib/calendar';
import { screenOf } from '@/lib/office';
import { dday, itemHref, type Item } from '@/lib/tasks';

const cell = `${td} fit:py-0`;
/** 주요 업무 표. 기한은 D-Day로 적고 날짜는 마우스를 올리면 나온다. 좁은 카드에서는 업무와 기한만 남긴다. */
export function TaskTable({ items, today, empty, dept = false, base = 9 }: { items: Item[]; today: string; empty: string; dept?: boolean; /** 좁은 화면에서 보여줄 줄 수. */ base?: number }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <div className={rowsBox}><table className="w-full table-fixed text-sm">
      <thead className="bg-stone-50"><tr className="fit:h-9"><th className={`${th} hidden w-18 @sm:table-cell`}>중요도</th><th className={th}>업무명</th><th className={`${th} hidden w-30 @md:table-cell`}>{dept ? '분류' : '메뉴'}</th><th className={`${th} w-20 text-right`}>기한</th></tr></thead>
      <tbody className="fit-table divide-y divide-stone-100">
        {items.map((item, n) => {
          const screen = screenOf(item);
          return (
            <tr key={item.ref} className={`hover:bg-orange-50 fit:h-9 ${n >= base ? 'unfit:hidden' : ''}`}>
              <td className={`${cell} hidden @sm:table-cell`}>{isEvent(item) ? <Badge>일정</Badge> : <Badge tone={`위험 ${item.risk}`}>{item.risk}</Badge>}</td>
              <td className="align-middle"><Link href={itemHref(item)} title={`${item.title} (${isEvent(item) ? item.from : `${item.by}까지`})`} className="block truncate px-3 py-2.5 font-medium fit:py-0">{item.title}</Link></td>
              <td className={`${cell} hidden truncate text-xs text-stone-600 @md:table-cell`}>{(dept ? screen?.group?.label : undefined) ?? screen?.label ?? '할 일'}</td>
              <td className={`${cell} text-right`} title={isEvent(item) ? item.from! : `${item.by}까지`}><Badge>{dday(item, today)}</Badge></td>
            </tr>
          );
        })}
      </tbody>
    </table></div>
  );
}
