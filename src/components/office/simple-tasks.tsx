'use client';

import { Repeat2 } from 'lucide-react';
import Link from 'next/link';
import { useRef, useState, useTransition } from 'react';
import { addSimple, checkSimple } from '@/app/(app)/tasks/simple-actions';
import { input, primaryButton } from '@/components/ui/styles';
import { shortDay } from '@/lib/dates';
import { everyText, readRepeat, type Every } from '@/lib/repeats';

export type SimpleItem = { ref: string; title: string; day: string; done: boolean; repeat: boolean; href: string };
const field = `${input} fit:min-h-9`;

/** 날짜와 내용만 적는 한 줄. '목요일마다'처럼 적으면 반복과 날짜를 맞춘다. */
export function SimpleForm({ today }: { today: string }) {
  const title = useRef<HTMLInputElement>(null);
  const touched = useRef(false);
  const [day, setDay] = useState(today);
  const [every, setEvery] = useState<Every | ''>('');
  const [error, setError] = useState('');
  const [pending, start] = useTransition();
  const type = (text: string) => {
    if (touched.current) return;
    const read = readRepeat(text, today);
    setDay(read?.day ?? today);
    setEvery(read?.every ?? '');
  };
  return (
    <div className="@container"><form className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] gap-2 p-3 fit:py-2 @lg:grid-cols-[minmax(0,1fr)_8.5rem_7.5rem_auto]" onSubmit={(e) => {
      e.preventDefault();
      const form = new FormData(e.currentTarget);
      start(async () => {
        const result = await addSimple(form).catch(() => null);
        if (!result?.ok) { setError(result?.message ?? '저장하지 못했습니다. ERP가 켜져 있는지 확인해 주세요.'); return; }
        setError('');
        touched.current = false;
        if (title.current) title.current.value = '';
        setDay(today);
        setEvery('');
        title.current?.focus();
      });
    }}>
      <input ref={title} name="title" required maxLength={200} aria-label="간단 할 일" placeholder="예: 확인 전화하기" autoComplete="off" onChange={(e) => type(e.target.value)} className={`${field} col-span-full @lg:col-span-1`} />
      <input name="day" type="date" required aria-label="날짜" value={day} onChange={(e) => { touched.current = true; setDay(e.target.value); }} className={`${field} !px-2`} />
      <select name="every" aria-label="반복" value={every} onChange={(e) => { touched.current = true; setEvery(e.target.value as Every | ''); }} className={`${field} !px-2`}>
        <option value="">한 번만</option>{day && <><option value="week">{everyText('week', day)}</option><option value="month">{everyText('month', day)}</option></>}</select>
      <button disabled={pending} className={`${primaryButton} shrink-0 whitespace-nowrap fit:min-h-9`}>{pending ? '넣는 중' : '넣기'}</button>
      {error && <p role="alert" className="col-span-full text-sm text-red-700">{error}</p>}
    </form></div>
  );
}

export function SimpleList({ items, today, empty }: { items: SimpleItem[]; today: string; empty: string }) {
  // 누르자마자 체크를 보여주고, 저장하지 못하면 되돌린다.
  const [flips, setFlips] = useState<Record<string, boolean>>({});
  const [error, setError] = useState('');
  const [, start] = useTransition();
  const flip = (item: SimpleItem) => {
    const next = !item.done;
    setFlips((f) => ({ ...f, [item.ref]: next }));
    start(async () => {
      const result = await checkSimple(item.ref, next).catch(() => null);
      setError(result?.ok ? '' : result?.message ?? '저장하지 못했습니다. ERP가 켜져 있는지 확인해 주세요.');
      setFlips((f) => Object.fromEntries(Object.entries(f).filter(([k]) => k !== item.ref)));
    });
  };
  if (!items.length) return <p className="px-4 py-4 text-center text-sm text-stone-500">{empty}</p>;
  return (
    <>
      {error && <p role="alert" className="px-4 pb-2 text-sm text-red-700">{error}</p>}
      <ul className="divide-y divide-stone-100 border-t border-stone-100">
        {items.map((i) => {
          const done = flips[i.ref] ?? i.done;
          const late = !done && i.day < today;
          return (
            <li key={i.ref} className="flex min-h-10 items-center gap-1 pl-2 pr-4 text-sm hover:bg-orange-50 fit:min-h-[2.125rem]">
              <label className="grid size-9 shrink-0 cursor-pointer fit:h-8 place-items-center"><input type="checkbox" checked={done} disabled={i.ref in flips} onChange={() => flip(i)} aria-label={`${i.title} 완료`} className="size-[1.125rem] cursor-pointer accent-orange-600" /></label>
              <Link href={i.href} title={i.title} className={`min-w-0 flex-1 truncate ${done ? 'text-stone-500 line-through' : ''}`}>{i.title}</Link>
              {i.repeat && <Repeat2 aria-label="되풀이됨" className="size-3.5 shrink-0 text-stone-400" />}
              <span className={`w-20 shrink-0 text-right text-xs tabular-nums ${late ? 'font-semibold text-red-700' : i.day === today && !done ? 'font-semibold text-orange-700' : 'text-stone-500'}`}>{i.day === today ? '오늘' : late ? `${shortDay(i.day)} 지남` : shortDay(i.day)}</span>
            </li>
          );
        })}
      </ul>
    </>
  );
}
