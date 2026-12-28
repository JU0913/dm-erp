'use client';

import { useState } from 'react';
import { input, secondaryButton } from '@/components/ui/styles';
import type { Candidate } from '@/lib/checkup';

/** 건강진단을 받을 직원과 받은 날. 고른 사람만 저장한다. */
export function RosterField({ list, today, did, general }: { list: Candidate[]; today: string; did: boolean; general: boolean }) {
  const [rows, setRows] = useState(list);
  const picked = rows.filter((r) => r.picked);
  const left = picked.filter((r) => !r.on);
  const set = (id: string, patch: Partial<Candidate>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <fieldset className="space-y-2 rounded-xl border border-stone-200 p-3.5">
      <legend className="px-1 text-sm font-medium">받을 직원 {picked.length}명 <span className="font-normal text-stone-600">받음 {picked.length - left.length}명 · <span className={left.length ? 'font-semibold text-red-700' : ''}>남음 {left.length}명</span></span></legend>
      <input type="hidden" name="roster" value={JSON.stringify(picked.map(({ id, name, on }) => ({ id, name, on })))} />
      <p className="text-xs text-stone-600">대상인 사람을 체크하고 받은 날을 적습니다. 병명이나 결과는 적지 마세요.{general && ' 사무직은 작업장과 떨어진 사무실에서만 일할 때 2년에 한 번입니다. 애매하면 해마다 받는 것으로 두세요.'}</p>
      {!rows.length && <p className="text-sm">직원명부에 등록한 직원이 없습니다.</p>}
      <ul className="divide-y divide-stone-100">{rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-1.5">
          <label className="flex min-h-10 min-w-0 flex-1 cursor-pointer items-center gap-2.5 text-sm">
            <input type="checkbox" checked={r.picked} onChange={(e) => set(r.id, { picked: e.target.checked })} className="size-5 shrink-0 accent-orange-600" />
            <span className="min-w-0"><strong className="font-medium">{r.name}</strong><span className="block text-xs text-stone-500">{[r.kind, r.department, ...r.tags].filter(Boolean).join(' · ')}</span></span>
          </label>
          {r.picked && <input type="date" aria-label={`${r.name} 받은 날`} max={today} value={r.on ?? ''} onChange={(e) => set(r.id, { on: e.target.value || null })} className={`${input} !w-36 ${r.on ? 'border-green-600' : ''}`} />}
        </li>
      ))}</ul>
      {left.length > 0 && <button type="button" onClick={() => setRows((all) => all.map((r) => (r.picked && !r.on ? { ...r, on: today } : r)))} className={secondaryButton}>남은 {left.length}명 모두 오늘 받음으로</button>}
      {did && left.length > 0 && <p role="alert" className="rounded-xl bg-amber-50 px-3 py-2 text-sm text-amber-900">아직 안 받은 사람이 있습니다. 다 받을 때까지는 &lsquo;예정 넣기&rsquo;로 저장해 두면 할 일에 계속 나옵니다.</p>}
    </fieldset>
  );
}
