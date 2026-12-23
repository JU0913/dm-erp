'use client';

import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { screenHits, type SearchHit } from '@/config/search';
import type { Role } from '@/lib/roles';
import { matchHits, MAX_QUERY } from '@/lib/search';

const WAIT_MS = 200;
const SCREENS = 6;

/** 화면 위쪽의 전체 검색. 메뉴는 바로, 직원·문서·할 일은 서버에서 찾는다. */
export function GlobalSearch({ role }: { role: Role }) {
  const router = useRouter();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [found, setFound] = useState<{ query: string; hits: SearchHit[]; error?: string }>({ query: '', hits: [] });
  const text = query.trim();
  const screens = useMemo(() => screenHits(role), [role]);

  useEffect(() => {
    if (!text) return;
    const abort = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ q: text }), signal: abort.signal });
        if (response.redirected) return setFound({ query: text, hits: [], error: '로그인이 끝났습니다. 화면을 새로 고쳐 주세요.' });
        if (!response.ok) throw new Error();
        setFound({ query: text, hits: (await response.json()).hits });
      } catch {
        if (!abort.signal.aborted) setFound({ query: text, hits: [], error: '직원·문서·할 일을 찾지 못했습니다. 잠시 뒤 다시 해 주세요.' });
      }
    }, WAIT_MS);
    return () => { clearTimeout(timer); abort.abort(); };
  }, [text]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); field.current?.focus(); field.current?.select(); }
    };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey); };
  }, []);

  const ready = found.query === text;
  const hits = [...matchHits(screens, text, SCREENS), ...(ready ? found.hits : [])];
  const current = Math.min(active, hits.length - 1);
  const show = open && text !== '';
  const go = (hit: SearchHit) => { setOpen(false); setQuery(''); field.current?.blur(); router.push(hit.href); };

  return (
    <div ref={box} role="search" className="relative min-w-0 flex-1 sm:max-w-sm">
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
      <input
        ref={field} type="text" value={query} maxLength={MAX_QUERY} placeholder="업무, 일정, 문서, 직원 검색" autoComplete="off"
        role="combobox" aria-label="전체 검색" aria-expanded={show} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={show && hits.length ? `${listId}-${current}` : undefined}
        onChange={(e) => { setQuery(e.target.value); setActive(0); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return; // 한글을 조합하는 중의 Enter는 넘긴다.
          if (e.key === 'Escape') { setOpen(false); return; }
          if (!show || !hits.length) return;
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((current + 1) % hits.length); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((current - 1 + hits.length) % hits.length); }
          if (e.key === 'Enter') { e.preventDefault(); go(hits[current]); }
        }}
        className="h-10 w-full min-w-0 rounded-xl border border-stone-200 bg-stone-50 pl-9 pr-3 text-sm placeholder:text-stone-500 focus:bg-white"
      />
      {show && (
        <div className="fixed inset-x-2 top-14 z-30 max-h-[70dvh] overflow-y-auto rounded-2xl border border-stone-200 bg-white p-2 shadow-lg sm:absolute sm:inset-x-0 sm:top-full sm:mt-1">
          <ul id={listId} role="listbox" aria-label="검색 결과">
            {hits.map((hit, i) => (
              <li key={`${hit.kind}-${hit.href}`} id={`${listId}-${i}`} role="option" aria-selected={i === current}
                ref={i === current ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                onPointerMove={() => i !== current && setActive(i)} onClick={() => go(hit)}
                className={`flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-1.5 text-sm ${i === current ? 'bg-orange-50' : ''}`}>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{hit.label}</span>
                  {hit.sub && <span className="block truncate text-xs text-stone-500">{hit.sub}</span>}
                </span>
                <span className="shrink-0 text-xs text-stone-500">{hit.kind}</span>
              </li>
            ))}
          </ul>
          <p role="status" className={hits.length && ready && !found.error ? 'sr-only' : 'px-3 py-2 text-sm text-stone-500'}>
            {!ready ? '찾는 중…' : found.error ?? (hits.length ? `${hits.length}건` : `'${text}'에 맞는 것이 없습니다.`)}
          </p>
        </div>
      )}
    </div>
  );
}
