// 화면 공통 기준(2026-12-31 디자인 개선). 카드는 숫자, 목록, 안내 세 가지뿐이고 간격과 높이는 여기서만 정한다.
// 새 화면은 board.tsx의 Panel·Metrics·Lines 대신 이것을 쓴다. 홈부터 적용했고, 승인을 받으면 나머지 화면도 옮긴다.
import type { LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

/** 큰 영역 사이 24px, 관련 카드 사이 20px, 카드 안쪽 좌우 20px. */
export const areaGap = 'gap-6';
export const cardGap = 'gap-5';
export const pagePad = '2xl:px-2 lg:pb-3 lg:pt-1';
const shell = 'min-w-0 rounded-2xl border border-stone-200 bg-white';
/** 목록 한 줄의 높이 46px. */
export const rowHeight = 'h-[2.875rem]';
const quietLink = 'inline-flex min-h-10 shrink-0 items-center text-[13px] font-medium text-stone-600 hover:text-orange-700 hover:underline';

export function PageTitle({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
      <div className="min-w-0"><h1 className="text-2xl font-bold">{title}</h1>{sub && <p className="mt-0.5 text-sm text-stone-600">{sub}</p>}</div>
      {actions && <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </div>
  );
}

export type Stat = { label: string; value: number | string; unit?: string; note: string; href: string; icon: LucideIcon; alert?: boolean; /** 0~100. 설명 옆에 막대를 그린다. */ percent?: number };
/** 1. 핵심 수치 카드. 칸마다 높이, 아이콘, 숫자 크기가 같다. */
export function Stats({ label, items }: { label: string; items: Stat[] }) {
  return (
    <ul aria-label={label} className="grid grid-cols-3 gap-2.5 sm:gap-5">
      {items.map(({ icon: Icon, ...m }) => (
        <li key={m.label} className="min-w-0">
          <Link href={m.href} className={`${shell} flex h-full items-center gap-4 px-2.5 py-3 hover:border-orange-300 sm:p-5`}>
            <span aria-hidden className="hidden size-11 shrink-0 place-items-center rounded-xl bg-orange-50 text-orange-700 md:grid"><Icon className="size-5" /></span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] tracking-tight text-stone-600 sm:text-sm sm:tracking-normal">{m.label}</span>
              <span className={`block text-[1.625rem] font-bold leading-9 tabular-nums ${m.alert && m.value !== 0 ? 'text-red-700' : ''}`}>{m.value}{m.unit && <span className="ml-0.5 text-sm font-medium text-stone-500">{m.unit}</span>}</span>
              <span className="flex h-4 items-center gap-2.5 text-xs text-stone-500"><span className="truncate">{m.note}</span>
                {m.percent !== undefined && <span aria-hidden className="hidden h-1.5 min-w-8 flex-1 overflow-hidden rounded-full bg-stone-200 sm:block"><span className="block h-full rounded-full bg-orange-600" style={{ width: `${Math.max(0, Math.min(100, m.percent))}%` }} /></span>}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 2. 업무 목록·정보 카드. 높이는 내용만큼이다. 보여줄 것이 없으면 empty만 적은 한 줄로 줄어든다. */
export function Card({ title, note, more, aside, empty, children, className = '' }: { title: string; note?: string; more?: { href: string; label: string }; aside?: ReactNode; empty?: string; children?: ReactNode; className?: string }) {
  return (
    <section aria-label={title} className={`${shell} ${className}`}>
      <div className={`flex min-h-13 items-center justify-between gap-3 px-5 ${empty ? '' : 'border-b border-stone-100'}`}>
        <h2 className="flex min-w-0 items-baseline gap-2 text-base font-semibold"><span className="shrink-0">{title}</span>{note && !empty && <span className="truncate text-[13px] font-normal text-stone-500">{note}</span>}</h2>
        {empty ? <span className="truncate text-[13px] text-stone-500">{empty}</span> : <>{aside}{more && <Link href={more.href} className={quietLink}>{more.label}</Link>}</>}
      </div>
      {!empty && children}
    </section>
  );
}

/** 한 카드 안에서 관련 정보를 나누는 작은 제목. */
export function CardPart({ title, note, more, children }: { title: string; note?: string; more?: { href: string; label: string }; children?: ReactNode }) {
  return (
    <section aria-label={title} className="border-stone-100 not-first:border-t">
      <div className="flex min-h-11 items-center justify-between gap-3 px-5"><h3 className="flex min-w-0 items-baseline gap-2 text-sm font-medium text-stone-700"><span className="shrink-0">{title}</span>{note && <span className="truncate text-[13px] font-normal text-stone-500">{note}</span>}</h3>
        {more && <Link href={more.href} className={quietLink}>{more.label}</Link>}</div>
      {children}
    </section>
  );
}

export type Row = { key: string; href: string; title: string; sub?: string; right?: string; badge?: ReactNode };
export function Rows({ items }: { items: Row[] }) {
  return (
    <ul className="@container divide-y divide-stone-100 px-2 pb-2">
      {items.map((i) => (
        <li key={i.key}>
          <Link href={i.href} title={[i.title, i.sub, i.right].filter(Boolean).join(' · ')} className={`${rowHeight} flex items-center gap-3 rounded-xl px-3 text-sm hover:bg-orange-50`}>
            <span className="min-w-0 flex-1 truncate">{i.title}</span>
            {i.sub && <span className="hidden max-w-40 shrink-0 truncate text-[13px] text-stone-500 @lg:block">{i.sub}</span>}
            {i.right && <span className="shrink-0 text-[13px] tabular-nums text-stone-500">{i.right}</span>}
            {i.badge}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** 남은 날. 지난 것만 붉게, 오늘은 주황, 나머지는 글자만 둔다. */
export function DDay({ text }: { text: string }) {
  const tone = /^D\+/.test(text) ? 'bg-red-100 text-red-800 font-semibold' : text === 'D-Day' ? 'bg-orange-100 text-orange-800 font-semibold' : 'text-stone-600';
  return <span className={`inline-block w-15 shrink-0 rounded-lg py-0.5 text-center text-[13px] tabular-nums ${tone}`}>{text}</span>;
}

/** 3. 상태·안내. 카드 안에서 할 말이 한두 줄일 때. */
export const Notice = ({ children }: { children: ReactNode }) => <p className="px-5 py-4 text-sm text-stone-600">{children}</p>;
