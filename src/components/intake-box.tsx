'use client';

import { FileUp } from 'lucide-react';

/** 끌어다 놓는 자리. 누르면 파일을 고른다. 읽고 저장하는 일은 intake.tsx가 한다. */
export function IntakeBox({ title, children, small = false }: { title: string; children?: string; small?: boolean }) {
  return (
    <button type="button" data-intake onClick={() => window.dispatchEvent(new Event('intake-pick'))} className={`flex w-full items-center gap-3 rounded-xl border border-dashed border-orange-300 bg-orange-50 px-4 text-left text-sm hover:border-orange-600 ${small ? 'py-2.5' : 'py-4'}`}>
      <FileUp aria-hidden className="size-5 shrink-0 text-orange-700" /><span><strong className="block font-semibold text-orange-900">{title}</strong>{children && <span className="text-stone-600">{children}</span>}</span>
    </button>
  );
}
