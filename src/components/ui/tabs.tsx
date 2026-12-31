'use client';

import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';

type Tab = { key: string; label: string; count: number; panel: ReactNode };
/** 긴 목록을 이어 붙이지 않고 나눠 보는 탭. 좌우 화살표로도 옮긴다. */
export function Tabs({ label, tabs, first }: { label: string; tabs: Tab[]; first: string }) {
  const id = useId();
  const [open, setOpen] = useState(first);
  const move = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    const next = tabs[(tabs.findIndex((t) => t.key === open) + step + tabs.length) % tabs.length].key;
    setOpen(next);
    document.getElementById(`${id}-${next}`)?.focus();
  };
  return (
    <section aria-label={label} className="min-w-0 rounded-2xl border border-stone-200 bg-white">
      <div role="tablist" aria-label={label} onKeyDown={move} className="thin-scroll flex min-h-13 items-stretch gap-6 overflow-x-auto border-b border-stone-200 px-5">
        {tabs.map((t) => (
          <button key={t.key} type="button" role="tab" id={`${id}-${t.key}`} aria-selected={t.key === open} aria-controls={`${id}-panel-${t.key}`} tabIndex={t.key === open ? 0 : -1} onClick={() => setOpen(t.key)}
            className={`inline-flex shrink-0 items-center gap-1.5 border-b-2 text-base ${t.key === open ? 'border-orange-600 font-semibold' : 'border-transparent text-stone-500 hover:text-stone-800'}`}>
            {t.label}<span className={`text-sm tabular-nums ${t.key === open ? 'text-orange-700' : ''}`}>{t.count}</span>
          </button>
        ))}
      </div>
      {tabs.map((t) => <div key={t.key} role="tabpanel" id={`${id}-panel-${t.key}`} aria-labelledby={`${id}-${t.key}`} hidden={t.key !== open}>{t.panel}</div>)}
    </section>
  );
}
