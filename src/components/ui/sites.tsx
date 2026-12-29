import { ExternalLink } from 'lucide-react';
import { SITES } from '@/config/sites';

/** 이 메뉴의 일을 하러 가는 공식 사이트. 새 창으로 연다. */
export function SiteLinks({ id }: { id: string }) {
  const sites = SITES[id as keyof typeof SITES];
  if (!sites) return null;
  return (
    <nav aria-label="사이트 바로가기" className="flex flex-wrap items-center gap-2 text-sm">
      <span className="text-stone-600">바로가기</span>
      {sites.map((s) => <a key={s.href} href={s.href} target="_blank" rel="noreferrer" title={s.what} className="inline-flex min-h-9 max-w-full items-center gap-1.5 rounded-full border border-stone-300 bg-white px-3 hover:border-orange-500 hover:bg-orange-50"><strong className="font-medium">{s.label}</strong><span className="hidden truncate text-xs text-stone-600 sm:inline">{s.what}</span><ExternalLink aria-hidden className="size-3.5 shrink-0 text-stone-500" /></a>)}
    </nav>
  );
}
