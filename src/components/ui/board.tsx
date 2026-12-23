// 홈과 현황판이 함께 쓰는 조각. 어느 화면에서나 카드, 제목, 표의 모양이 같다.
import Link from 'next/link';
import type { ReactNode } from 'react';
import { Badge } from './split-view';

export function PageHead({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1"><h1 className="text-xl font-bold">{title}</h1>{sub && <p className="text-sm text-stone-600">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

export type Metric = { label: string; value: number | string; unit?: string; note?: string; href: string; alert?: boolean; /** 0~100. 있으면 막대를 함께 그린다. */ percent?: number };
/** 핵심 숫자. 카드 어디를 눌러도 그 조건의 목록으로 간다. */
export function Metrics({ items, label }: { items: Metric[]; label: string }) {
  return (
    <ul aria-label={label} className="mb-4 grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 sm:grid-cols-3 xl:auto-cols-fr xl:grid-flow-col xl:grid-cols-none">
      {items.map((m) => (
        <li key={m.label} className="min-w-0 bg-white last:odd:col-span-2 sm:last:odd:col-span-1">
          <Link href={m.href} className="block h-full px-4 py-3 hover:bg-orange-50">
            <span className="block truncate text-sm text-stone-700">{m.label}</span>
            <span className={`mt-0.5 block font-bold tabular-nums ${m.value.toLocaleString('ko-KR').length > 7 ? 'text-lg leading-[1.875rem]' : 'text-2xl'} ${m.alert && m.value !== 0 ? 'text-red-700' : 'text-stone-900'}`}>
              {typeof m.value === 'number' ? m.value.toLocaleString('ko-KR') : m.value}{m.unit && <span className="ml-0.5 text-sm font-medium text-stone-500">{m.unit}</span>}
            </span>
            {m.percent !== undefined && <Bar percent={m.percent} />}
            {m.note && <span className="mt-0.5 block truncate text-xs text-stone-500">{m.note}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function Bar({ percent, soft }: { percent: number; soft?: boolean }) {
  return <span aria-hidden className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-stone-200"><span className={`block h-full rounded-full ${soft ? 'bg-orange-400' : 'bg-stone-700'}`} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></span>;
}

export function Panel({ title, note, more, children, className = '' }: { title: string; note?: string; more?: { href: string; label: string }; children: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`min-w-0 overflow-hidden rounded-2xl border border-stone-200 bg-white ${className}`}>
      <div className="flex min-h-11 items-center justify-between gap-3 border-b border-stone-100 px-4">
        <h2 className="flex min-w-0 items-baseline gap-2 font-semibold"><span className="truncate">{title}</span>{note && <span className="shrink-0 text-xs font-normal text-stone-500">{note}</span>}</h2>
        {more && <Link href={more.href} className="inline-flex min-h-11 shrink-0 items-center text-xs font-medium text-stone-600 hover:text-orange-700 hover:underline">{more.label}</Link>}
      </div>
      {children}
    </section>
  );
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="px-4 py-6 text-center text-sm text-stone-500">{children}</p>;

/** 한 줄짜리 목록. */
export function Lines({ items, empty }: { items: { key: string; href: string; title: string; sub?: string; right?: string; badge?: string }[]; empty: string }) {
  if (!items.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="divide-y divide-stone-100">
      {items.map((i) => (
        <li key={i.key}>
          <Link href={i.href} className="flex min-h-11 items-center gap-3 px-4 py-1.5 text-sm hover:bg-orange-50">
            <span className="min-w-0 flex-1"><span className="block truncate">{i.title}</span>{i.sub && <span className="block truncate text-xs text-stone-500">{i.sub}</span>}</span>
            {i.right && <span className="shrink-0 text-xs tabular-nums text-stone-600">{i.right}</span>}
            {i.badge && <Badge>{i.badge}</Badge>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

export type BarRow = { key: string; label: string; text: string; percent: number; href: string; /** 아래에 나란히 놓고 견줄 값. */ second?: { text: string; percent: number } };
/** 이름, 막대, 숫자를 한 줄에 놓은 현황. */
export function BarRows({ rows, empty }: { rows: BarRow[]; empty: string }) {
  if (!rows.length) return <Empty>{empty}</Empty>;
  return (
    <ul className="px-2 py-1.5">
      {rows.map((r) => (
        <li key={r.key}>
          <Link href={r.href} className="grid min-h-9 grid-cols-[minmax(0,1fr)_minmax(3rem,1fr)_6rem] items-center gap-3 rounded-xl px-2 py-1 text-sm hover:bg-orange-50">
            <span className="truncate">{r.label}</span>
            <span className={r.second ? 'space-y-2.5' : '-mt-1.5'}><Bar percent={r.percent} />{r.second && <Bar percent={r.second.percent} soft />}</span>
            <span className="text-right text-xs tabular-nums text-stone-700">{r.text}{r.second && <span className="block text-stone-500">{r.second.text}</span>}</span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
export const th = 'whitespace-nowrap px-3 py-2 text-left text-xs font-medium text-stone-500';
export const td = 'px-3 py-2 align-middle';
/** 분할 화면의 상세 제목. */
export const sectionTitle = 'mb-2 border-l-[3px] border-orange-600 pl-2 text-sm font-semibold';
