'use client';

import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react';
import { useState } from 'react';
import { SaveForm } from '@/components/ui/save-form';
import { input, secondaryButton } from '@/components/ui/styles';
import { saveStaffOrder } from './order-actions';

const icon = 'grid size-9 place-items-center rounded-lg border border-stone-300 bg-white hover:bg-stone-50 disabled:opacity-40';
function Names({ name, title, initial }: { name: string; title: string; initial: string[] }) {
  const [list, setList] = useState(initial);
  const [text, setText] = useState('');
  const move = (i: number, by: number) => setList((l) => { const next = [...l]; [next[i], next[i + by]] = [next[i + by], next[i]]; return next; });
  const add = () => { const value = text.trim(); if (value && !list.includes(value)) setList([...list, value]); setText(''); };
  return (
    <fieldset className="space-y-1.5 text-sm">
      <legend className="mb-1.5 font-semibold">{title}</legend>
      <ol className="space-y-1.5">
        {list.map((v, i) => (
          <li key={v} className="flex items-center gap-1.5 rounded-xl border border-stone-200 py-1 pl-3 pr-1"><input type="hidden" name={name} value={v} /><span className="w-6 tabular-nums text-stone-500">{i + 1}</span><span className="flex-1 font-medium">{v}</span>
            <button type="button" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`${v} 위로`} className={icon}><ArrowUp aria-hidden className="size-4" /></button>
            <button type="button" disabled={i === list.length - 1} onClick={() => move(i, 1)} aria-label={`${v} 아래로`} className={icon}><ArrowDown aria-hidden className="size-4" /></button>
            <button type="button" disabled={list.length === 1} onClick={() => setList(list.filter((x) => x !== v))} aria-label={`${v} 빼기`} className={icon}><X aria-hidden className="size-4" /></button></li>
        ))}
      </ol>
      <div className="flex gap-2"><input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} maxLength={50} aria-label={`${title}에 더할 이름`} placeholder="더할 이름" className={input} /><button type="button" onClick={add} className={`${secondaryButton} shrink-0`}><Plus aria-hidden className="size-4" />더하기</button></div>
    </fieldset>
  );
}

export function OrderForm({ departments, ranks }: { departments: string[]; ranks: string[] }) {
  return (
    <SaveForm action={saveStaffOrder} submitLabel="순서 저장">
      <p className="text-sm text-stone-600">위에 있을수록 먼저 나옵니다. 여기서 빼도 직원 정보는 바뀌지 않고, 순서에 없는 부서와 직급은 맨 뒤에 나옵니다.</p>
      <Names name="departments" title="부서 순서" initial={departments} />
      <Names name="ranks" title="직급 순서" initial={ranks} />
    </SaveForm>
  );
}
