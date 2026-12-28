'use client';

import { useActionState, useEffect, useRef } from 'react';
import { moveWork } from '@/app/(app)/work/move-actions';

/** 단계판의 카드에서 다음 칸을 고르면 바로 옮긴다. */
export function MoveSelect({ id, value, options, title }: { id: string; value: string; options: string[]; title: string }) {
  const [state, action, pending] = useActionState(moveWork, null);
  const form = useRef<HTMLFormElement>(null);
  // 저장하지 못했으면 고르기 전 칸으로 되돌린다.
  useEffect(() => { if (state && !state.ok) form.current?.reset(); }, [state]);
  return (
    <form ref={form} action={action} className="mt-2">
      <input type="hidden" name="id" value={id} />
      <select key={value} name="to" defaultValue={value} disabled={pending} aria-label={`${title} 단계 옮기기`} onChange={() => form.current?.requestSubmit()} className="min-h-9 w-full rounded-lg border border-stone-300 bg-white px-2 text-xs text-stone-700">
        {!value && <option value="">옮길 칸 고르기</option>}
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
      {state && !state.ok && <p role="alert" className="mt-1 text-xs text-red-700">{state.message}</p>}
    </form>
  );
}
