'use client';

import { FileSpreadsheet, FolderOpen } from 'lucide-react';
import { useActionState } from 'react';
import { openLink } from '@/app/(app)/hr/links/actions';

/** C드라이브의 파일이나 폴더를 이 PC의 프로그램으로 연다. */
export function PcOpen({ id, name, className }: { id: string; name: string; className: string }) {
  const [state, open, pending] = useActionState(openLink, null);
  const Icon = name.endsWith('폴더') ? FolderOpen : FileSpreadsheet;
  return (
    <form action={open} className="contents">
      <input type="hidden" name="id" value={id} />
      <button disabled={pending} title="이 PC의 C드라이브에서 열기" className={className}><Icon aria-hidden className="size-4 shrink-0 text-orange-700" /><span className="min-w-0 text-left">{pending ? '여는 중…' : name}</span></button>
      {state && !pending && <p role={state.ok ? 'status' : 'alert'} className={`fixed inset-x-4 bottom-20 z-50 mx-auto w-fit max-w-lg whitespace-pre-line break-all rounded-xl px-4 py-3 text-sm text-white shadow-lg lg:bottom-6 ${state.ok ? 'bg-stone-800' : 'bg-red-800'}`}>{state.message}</p>}
    </form>
  );
}
