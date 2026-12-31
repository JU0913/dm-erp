'use client';

import { useEffect, useRef, useState } from 'react';
import { allMenuItems, menuGroups } from '@/config/menu';
import { isRegisterKey } from '@/lib/work';
import { guess, isQuick } from '@/lib/quick';

const GROUPS = menuGroups.map((g) => ({ id: g.id, label: g.label, list: allMenuItems.filter((s) => s.group?.id === g.id && isRegisterKey(s.id) && s.id !== 'postings' && s.id !== 'equipment') })).filter((g) => g.list.length);

/** 넣을 목록. 같은 폼의 업무 이름(title)을 보고 저절로 고르고, 사람이 고르면 그대로 둔다. */
export function MenuSelect({ className, empty, quickOnly = false, title = '' }: { className: string; empty: string; /** 바로 넣을 수 있는 목록만 */ quickOnly?: boolean; title?: string }) {
  const ref = useRef<HTMLSelectElement>(null);
  const pick = (text: string) => { const menu = guess(text)?.menu; return menu && (!quickOnly || isQuick(menu)) && GROUPS.some((g) => g.list.some((s) => s.id === menu)) ? menu : ''; };
  const [value, setValue] = useState<string>(() => pick(title));
  const touched = useRef(false);
  useEffect(() => {
    const form = ref.current?.form;
    const field = form?.elements.namedItem('title');
    if (!form || !(field instanceof HTMLInputElement) || field.type === 'hidden') return;
    const sync = () => { if (!touched.current) setValue(pick(field.value)); };
    const reset = () => { touched.current = false; setValue(''); };
    field.addEventListener('input', sync);
    form.addEventListener('reset', reset);
    return () => { field.removeEventListener('input', sync); form.removeEventListener('reset', reset); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <select ref={ref} name="menu" data-no-draft aria-label="넣을 목록" value={value} onChange={(e) => { touched.current = true; setValue(e.target.value); }} className={className}>
      <option value="">{empty}</option>
      {GROUPS.map((g) => { const list = g.list.filter((s) => !quickOnly || isQuick(s.id as never)); return list.length > 0 && <optgroup key={g.id} label={g.label}>{list.map((s) => <option key={s.id} value={s.id}>{s.label}{isQuick(s.id as never) ? '' : ' (이어서 적기)'}</option>)}</optgroup>; })}
    </select>
  );
}
