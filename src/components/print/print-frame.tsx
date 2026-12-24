'use client';

import { useRef, useState, type ReactNode } from 'react';
import { primaryButton, secondaryButton } from '@/components/ui/styles';

/** 양식 칸은 크기가 정해져 있다. 글이 넘치는 칸(data-fit)은 들어갈 때까지 줄인다. */
function shrink(doc: Document) {
  for (const box of doc.querySelectorAll<HTMLElement>('[data-fit]')) {
    const inner = box.firstElementChild as HTMLElement | null;
    for (let size = 1; inner && size > 0.5 && inner.getBoundingClientRect().height > box.getBoundingClientRect().height + 0.5; size -= 0.04) inner.style.zoom = String(size);
  }
}

/** 완성된 A4 문서(HTML)를 보여주고 그 문서만 인쇄한다. 문서 안의 스크립트는 실행되지 않는다. */
export function PrintFrame({ html, title, landscape, children }: { html: string; title: string; landscape: boolean; children?: ReactNode }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [height, setHeight] = useState(1123);
  return (
    <>
      <div className="sticky top-0 z-10 flex flex-wrap items-center justify-center gap-2 border-b border-stone-200 bg-white p-3">
        {children}
        <button type="button" onClick={() => frame.current?.contentWindow?.print()} className={primaryButton}>인쇄</button>
        <button type="button" onClick={() => window.close()} className={secondaryButton}>닫기</button>
      </div>
      <div className="overflow-x-auto p-4">
        <iframe ref={frame} title={title} srcDoc={html} sandbox="allow-same-origin allow-modals" onLoad={(e) => { if (e.currentTarget.contentDocument) shrink(e.currentTarget.contentDocument); setHeight(Math.max(700, e.currentTarget.contentDocument?.body.scrollHeight ?? 0)); }}
          className="mx-auto block bg-white shadow" style={{ width: landscape ? '297mm' : '210mm', height }} />
      </div>
    </>
  );
}
