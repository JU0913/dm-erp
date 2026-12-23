import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { card } from './styles';

/** 목록 + 오른쪽 상세 패널. 1024px 미만에서는 상세를 열면 목록 대신 전체 화면으로 보여준다. */
export function SplitView({ title, description, actions, top, list, detail, backHref }: {
  title?: string; description?: string; actions?: ReactNode; /** 목록 위에 놓는 것. 상세를 열기 전에는 전체 너비를 쓴다. */ top?: ReactNode; list: ReactNode; detail?: ReactNode; backHref: string;
}) {
  return (
    <div className={`mx-auto max-w-[90rem]`}>
      {title && (
        <div className={`mb-4 flex-wrap items-start justify-between gap-4 ${detail ? 'hidden lg:flex' : 'flex'}`}>
          <div>
            <h1 className="text-xl font-bold">{title}</h1>
            {description && <p className="mt-1 text-sm text-stone-600">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {top && !detail && <div className="mb-5">{top}</div>}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_30rem]">
        <div className={`min-w-0 space-y-6 ${detail ? 'hidden lg:block' : ''}`}>{detail && top}{list}</div>
        {detail ? (
          <section aria-label="상세" className={card}>
            <Link href={backHref} className="mb-3 inline-flex min-h-10 items-center gap-1 text-sm text-stone-600 hover:text-stone-900 lg:hidden">
              <ArrowLeft aria-hidden className="size-4" /> 목록으로
            </Link>
            {detail}
          </section>
        ) : (
          <p className="hidden rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500 lg:block">왼쪽에서 항목을 고르면 여기에 상세가 나옵니다.</p>
        )}
      </div>
    </div>
  );
}

const BADGE: Record<string, string> = {
  현재: 'bg-green-100 text-green-800', 운영: 'bg-green-100 text-green-800',
  발행: 'bg-green-100 text-green-800', 완료: 'bg-green-100 text-green-800', '사용 중': 'bg-green-100 text-green-800',
  '진행 중': 'bg-sky-100 text-sky-800', '받을 예정': 'bg-amber-100 text-amber-900', '조치 필요': 'bg-red-100 text-red-800',
  예정: 'bg-orange-100 text-orange-800', '작성 중': 'bg-orange-100 text-orange-800',
  폐기: 'bg-red-100 text-red-800',
  '확정 전': 'bg-orange-100 text-orange-800', '입력 필요': 'bg-orange-100 text-orange-800', '기한 지남': 'bg-red-600 text-white', '오늘 마감': 'bg-red-100 text-red-800',
  '위험 높음': 'border border-red-300 text-red-700', '위험 보통': 'border border-orange-300 text-orange-700', '위험 낮음': 'border border-stone-300 text-stone-600',
};

export function Badge({ children }: { children: string }) {
  return <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${BADGE[children] ?? (children.startsWith('임박') ? BADGE['오늘 마감'] : children.endsWith('모자람') ? 'bg-sky-100 text-sky-800' : 'bg-stone-100 text-stone-600')}`}>{children}</span>;
}

export function ListLink({ href, selected, title, sub, note, badge }: { href: string; selected: boolean; title: string; sub?: string; note?: string; badge?: string | string[] }) {
  return (
    <li>
      <Link href={href} aria-current={selected ? 'true' : undefined} className={`flex min-h-14 items-center justify-between gap-3 px-5 py-3 text-sm ${selected ? 'bg-orange-50' : 'hover:bg-stone-50'}`}>
        <span className="min-w-0">
          <span className="block font-medium">{title}</span>
          {note && <span className="block text-stone-700">{note}</span>}
          {sub && <span className="block text-stone-500">{sub}</span>}
        </span>
        {badge && <span className="flex shrink-0 flex-col items-end gap-1 sm:flex-row">{[badge].flat().map((b) => <Badge key={b}>{b}</Badge>)}</span>}
      </Link>
    </li>
  );
}

export const listBox = 'divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white';

export function Loading({ children }: { children: ReactNode }) {
  return <Suspense fallback={<p className="text-sm text-stone-500">불러오는 중…</p>}>{children}</Suspense>;
}

export type SearchParams = Promise<{ id?: string; new?: string }>;
