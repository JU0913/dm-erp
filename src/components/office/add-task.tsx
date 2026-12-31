'use client';

import { Plus, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { quickAdd } from '@/app/(app)/work/actions';
import { MenuSelect } from '@/components/office/menu-select';
import { SaveForm } from '@/components/ui/save-form';
import { input, primaryButton } from '@/components/ui/styles';
import { RISKS } from '@/lib/tasks';

const field = 'block space-y-1.5 text-sm font-medium';
/** 업무 등록 창. 꼭 필요한 네 칸만 묻고, 더 적을 것이 있는 목록이면 채운 등록 화면으로 이어진다. */
export function AddTask({ today }: { today: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  // 등록하고 다른 화면으로 가면 닫아 둔다. 돌아왔을 때 창이 남아 있지 않게 한다.
  useEffect(() => { const box = ref.current; return () => box?.close(); }, []);
  const close = () => ref.current?.close();
  return (
    <>
      <button type="button" onClick={() => ref.current?.showModal()} className={primaryButton}><Plus aria-hidden className="size-4" />업무 등록</button>
      <dialog ref={ref} aria-label="업무 등록" onClick={(e) => e.target === e.currentTarget && close()} className="m-auto w-[30rem] max-w-[calc(100vw-2rem)] rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-black/40">
        <div className="flex min-h-14 items-center justify-between border-b border-stone-200 pl-6 pr-3"><h2 className="text-lg font-bold">업무 등록</h2>
          <button type="button" aria-label="닫기" onClick={close} className="grid size-10 place-items-center rounded-xl hover:bg-stone-100"><X aria-hidden className="size-5" /></button></div>
        <div className="px-6 py-5">
          <SaveForm action={quickAdd} submitLabel="등록" clear>
            <label className={field}><span>업무 이름<span className="text-red-700"> (필수)</span></span><input name="title" required maxLength={200} placeholder="예: 리프트 정기점검 예약" className={input} /></label>
            <label className={field}><span>넣을 목록</span><MenuSelect className={input} empty="할 일 (목록 없음)" /><span className="block text-[13px] font-normal text-stone-500">이름을 보고 골라 둡니다. &lsquo;이어서 적기&rsquo;가 붙은 목록은 나머지 칸을 적는 화면이 열립니다.</span></label>
            <div className="grid grid-cols-2 gap-4">
              <label className={field}><span>마감일<span className="text-red-700"> (필수)</span></span><input name="due_on" type="date" required defaultValue={today} className={input} /></label>
              <label className={field}><span>중요도</span><select name="risk" defaultValue="보통" className={input}>{RISKS.map((r) => <option key={r}>{r}</option>)}</select></label>
            </div>
          </SaveForm>
          <p className="mt-4 border-t border-stone-100 pt-3 text-[13px] text-stone-600">시작일이나 메모까지 적으려면 <Link href="/tasks?new" className="font-medium text-orange-700 underline">자세히 등록</Link></p>
        </div>
      </dialog>
    </>
  );
}
