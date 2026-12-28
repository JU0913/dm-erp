import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { isValidElement, Suspense, type ReactNode } from 'react';
import { card, fitPage } from './styles';

const pane = 'relative fit:min-h-0 fit:overflow-y-auto [scrollbar-width:thin]';
/** 목록 카드가 짧으면 창 아래까지 늘이고, 길면 이 칸 안에서만 굴린다. */
const stretch = 'fit:flex fit:flex-col fit:[&>*]:shrink-0 fit:[&>*:last-child]:grow fit:[&>section:last-child]:flex fit:[&>section:last-child]:flex-col fit:[&>section:last-child>ul:last-child]:grow';

/**
 * 목록 + 오른쪽 상세 패널. 1024px 미만에서는 상세를 열면 목록 대신 전체 화면으로 보여준다.
 * 넉넉한 창에서는 페이지가 움직이지 않고 목록과 상세가 각자 창 높이를 채운다.
 */
export function SplitView({ title, description, actions, top, list, detail, backHref, fit = true, wide = false, preset = false, roomy = false }: {
  title?: string; description?: string; actions?: ReactNode; /** 목록 위에 놓는 것. 상세를 열기 전에는 목록을 오른쪽에 두고 넓게 쓴다. */ top?: ReactNode; list: ReactNode; detail?: ReactNode; backHref: string;
  /** 다른 화면 안에 넣을 때는 끈다. */ fit?: boolean;
  /** 목록을 좁히고 상세를 넓게 쓴다. */ wide?: boolean;
  /** 고르기 전에 미리 보여주는 상세. 좁은 화면에서는 목록을 먼저 보여준다. */ preset?: boolean;
  /** 고르기 전에는 상세 자리를 비우지 않고 목록을 화면 가득 쓴다. */ roomy?: boolean;
}) {
  const full = (classes: string) => (fit ? classes : '');
  const opened = Boolean(detail) && !preset;
  const columns = wide ? 'lg:grid-cols-[18rem_minmax(0,1fr)] xl:grid-cols-[21rem_minmax(0,1fr)]' : 'lg:grid-cols-[minmax(0,1fr)_24rem] xl:grid-cols-[minmax(0,1fr)_30rem]';
  const alone = roomy && !detail;
  const grid = `grid grid-cols-1 items-start gap-5 ${full('fit:min-h-0 fit:flex-1 fit:items-stretch fit:grid-rows-[minmax(0,1fr)] fit:gap-4')}`;
  return (
    <div className={full(fitPage)}>
      {title && (
        <div className={`mb-4 flex-wrap items-start justify-between gap-4 fit:mb-3 ${opened ? 'hidden lg:flex' : 'flex'}`}>
          <div>
            <h1 className="text-xl font-bold">{title}</h1>
            {description && <p className="mt-1 text-sm text-stone-600">{description}</p>}
          </div>
          {actions}
        </div>
      )}
      {top && !detail ? (
        <div className={`${grid} fit:grid-cols-[minmax(0,1fr)_30rem]`}>
          <div className="min-w-0 fit:min-h-0">{top}</div>
          <div className={`min-w-0 space-y-6 ${full(`${pane} ${stretch}`)}`}>{list}</div>
        </div>
      ) : (
        <div className={`${grid} ${alone ? '' : columns}`}>
          <div className={`min-w-0 space-y-6 ${full(`${pane} ${stretch}`)} ${opened ? 'hidden lg:block' : ''}`}>{top}{list}</div>
          {detail ? (
            // 다른 항목을 고르면 맨 위부터 보이게 새로 그린다.
            <section key={isValidElement(detail) ? detail.key : undefined} aria-label="상세" className={`${card} ${full(pane)} ${preset ? 'hidden lg:block' : ''}`}>
              <Link href={backHref} className={`mb-3 inline-flex min-h-10 items-center gap-1 text-sm text-stone-600 hover:text-stone-900 ${top || roomy ? '' : 'lg:hidden'}`}>
                <ArrowLeft aria-hidden className="size-4" /> 목록으로
              </Link>
              {detail}
            </section>
          ) : !alone && (
            <p className={`hidden rounded-2xl border border-dashed border-stone-300 p-8 text-center text-sm text-stone-500 lg:block ${full('fit:grid fit:place-items-center')}`}>왼쪽에서 항목을 고르면 여기에 상세가 나옵니다.</p>
          )}
        </div>
      )}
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
  '모두 마침': 'bg-green-100 text-green-800', '위험 높음': 'border border-red-300 text-red-700', '위험 보통': 'border border-orange-300 text-orange-700', '위험 낮음': 'border border-stone-300 text-stone-600',
};

/** D-Day는 지났으면 진하게, 3일 안이면 옅게 강조한다. */
const ddayTone = (text: string) => (/^D\+/.test(text) ? BADGE['기한 지남'] : /^D-(Day|[1-3])$/.test(text) ? BADGE['오늘 마감'] : undefined);
/** tone: 글자와 다른 이름의 색을 쓸 때. */
export function Badge({ children, tone = children }: { children: string; tone?: string }) {
  return <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${BADGE[tone] ?? ddayTone(children) ?? (children.startsWith('임박') ? BADGE['오늘 마감'] : children.endsWith('모자람') ? 'bg-sky-100 text-sky-800' : 'bg-stone-100 text-stone-600')}`}>{children}</span>;
}

/** 좁은 목록에 쓰는 한두 줄짜리 항목. */
export function SlimLink({ href, selected, title, badge }: { href: string; selected: boolean; title: string; badge?: string }) {
  return (
    <li>
      <Link href={href} aria-current={selected ? 'true' : undefined} className={`flex min-h-11 items-center justify-between gap-2 px-3.5 py-1.5 text-sm lg:min-h-9 ${selected ? 'bg-orange-50 font-semibold text-orange-800' : 'hover:bg-stone-50'}`}>
        <span className="min-w-0">{title}</span>{badge && <Badge>{badge}</Badge>}
      </Link>
    </li>
  );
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
