'use client';

import { Check, Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { card, input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { metricOf } from '@/config/safety';
import type { Goal, Suggestion } from '@/lib/safety';
import { saveGoals } from '../doc-actions';

type Row = Goal & { on: boolean; basis?: string };
/** auto: 우리 회사 자료로 채운 값에서 고른다. 아니면 저장한 목표를 고친다. */
export function GoalForm({ year, source, auto, facts, saved, suggestions, closeHref, wide = false }: { year: number; source: number; auto: boolean; facts: string[][]; saved: Goal[]; suggestions: Suggestion[]; closeHref?: string; /** 아직 목표가 없어 화면을 넓게 쓸 때 */ wide?: boolean }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>(() => [
    ...suggestions.map((s): Row => { const mine = saved.find((g) => g.key === s.key); return { key: s.key, title: mine?.title ?? s.label, target: auto ? s.target : mine?.target ?? s.target, owner: mine?.owner || s.owner, text: '', done: false, basis: s.basis, on: auto ? s.picked || Boolean(mine) : Boolean(mine) }; }),
    ...saved.filter((g) => !metricOf(g.key)).map((g) => ({ ...g, on: true })),
  ]);
  const [message, setMessage] = useState('');
  const [busy, start] = useTransition();
  const change = (key: string, part: Partial<Row>) => setRows((list) => list.map((r) => (r.key === key ? { ...r, ...part } : r)));
  const picked = rows.filter((r) => r.on);
  const save = () => start(async () => {
    const result = await saveGoals(picked, year);
    if (result?.ok) router.replace(`/safety/goals?y=${year}`); else setMessage(result?.message ?? '저장하지 못했습니다.');
  });
  const small = `${input} !min-h-9 !px-2.5`;
  return (
    <form onSubmit={(e) => { e.preventDefault(); save(); }} aria-label="목표 정하기" className={`${card} space-y-3 text-sm`}>
      <div className="flex items-start justify-between gap-2"><h2 className="text-lg font-bold">{year}년 목표 {auto ? '자동 설정' : '고치기'}</h2>{closeHref && <Link href={closeHref} className="inline-flex min-h-9 items-center text-stone-600 hover:underline">닫기</Link>}</div>
      {auto && <div className="rounded-xl bg-stone-50 px-4 py-2"><p className="py-1 text-xs font-semibold text-stone-600">불러온 {source}년 자료</p><dl className={wide ? 'gap-x-8 sm:grid sm:grid-cols-2 xl:grid-cols-3' : ''}>{facts.map(([k, v]) => <div key={k} className="flex justify-between gap-3 py-0.5"><dt className="text-stone-600">{k}</dt><dd className="text-right font-medium">{v}</dd></div>)}</dl></div>}
      <p className="text-stone-600">{auto ? '넣을 목표를 고르고 숫자를 우리 회사에 맞게 바꾸세요. 숫자는 법에서 정한 값이 아니라 처음 채워 둔 값입니다.' : '빼려면 체크를 끄세요.'}</p>
      <ul className={`divide-y divide-stone-100 border-y border-stone-100 ${wide ? 'lg:grid lg:grid-cols-2 lg:gap-x-8' : ''}`}>
        {rows.map((r) => { const metric = metricOf(r.key); return (
          <li key={r.key} className="py-2">
            <div className="flex items-start gap-2.5"><input type="checkbox" checked={r.on} onChange={(e) => change(r.key, { on: e.target.checked })} aria-label={r.title || '직접 추가한 목표'} className="mt-1 size-4 shrink-0 accent-orange-600" />
              <div className="min-w-0 flex-1">{metric ? <><strong>{r.title}</strong>{r.basis && <span className="block text-xs text-stone-600">{r.basis}</span>}</> : <input value={r.title} onChange={(e) => change(r.key, { title: e.target.value })} required={r.on} maxLength={60} aria-label="목표 이름" placeholder="목표 이름" className={small} />}</div>
              {!metric && <button type="button" onClick={() => setRows(rows.filter((x) => x.key !== r.key))} aria-label="빼기" className="grid size-9 place-items-center rounded-lg hover:bg-stone-100"><X aria-hidden className="size-4" /></button>}</div>
            {r.on && <div className="mt-1.5 grid grid-cols-2 gap-2 pl-6">
              {metric ? <label className="flex items-center gap-1.5"><span className="sr-only">{r.title} 목표</span><input type="number" min={0} max={metric.unit === '%' ? 100 : 10000} required value={r.target} onChange={(e) => change(r.key, { target: Number(e.target.value) })} className={`${small} tabular-nums`} /><span className="shrink-0">{metric.unit}{metric.way === 'most' ? ' 이하' : metric.unit === '%' ? '' : ' 이상'}</span></label>
                : <input value={r.text} onChange={(e) => change(r.key, { text: e.target.value })} maxLength={200} aria-label="목표 내용" placeholder="무엇을 언제까지" className={small} />}
              <input value={r.owner} onChange={(e) => change(r.key, { owner: e.target.value })} maxLength={40} aria-label={`${r.title} 담당`} placeholder="담당" className={small} />
              {!metric && <label className="col-span-2 flex min-h-9 items-center gap-2"><input type="checkbox" checked={r.done} onChange={(e) => change(r.key, { done: e.target.checked })} className="size-4 accent-orange-600" />달성했습니다</label>}</div>}
          </li>); })}
      </ul>
      <button type="button" onClick={() => setRows([...rows, { key: `own-${Date.now().toString(36)}`, title: '', target: 0, owner: '', text: '', done: false, on: true }])} className={secondaryButton}><Plus aria-hidden className="size-4" />목표 더하기</button>
      {message && <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-red-800">{message}</p>}
      <button disabled={busy || !picked.length} className={`${wide ? 'w-full sm:w-auto' : 'w-full'} ${primaryButton}`}><Check aria-hidden className="size-4" />{busy ? '저장 중…' : `체크한 목표 ${picked.length}개 저장`}</button>
    </form>
  );
}
