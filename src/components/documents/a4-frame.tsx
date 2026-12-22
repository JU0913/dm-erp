"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";

const A4_W = 794; // 210mm @ 96dpi
const A4_H = 1123; // 297mm

export interface A4FrameHandle {
  print(): void;
}

/** A4 문서를 폭에 맞춰 축소해 보여 준다. 스크립트 없는 sandbox iframe. */
export const A4Frame = forwardRef<A4FrameHandle, { html: string; title: string }>(function A4Frame({ html, title }, ref) {
  const wrap = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(A4_H);

  useImperativeHandle(ref, () => ({
    print() {
      frame.current?.contentWindow?.print();
    },
  }));

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / A4_W)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const onLoad = () => {
    const doc = frame.current?.contentDocument;
    if (doc) setHeight(Math.max(A4_H, doc.documentElement.scrollHeight));
  };

  return (
    <div ref={wrap} className="w-full" style={{ height: height * scale }}>
      <iframe
        ref={frame}
        title={title}
        srcDoc={html}
        onLoad={onLoad}
        sandbox="allow-same-origin allow-modals"
        className="origin-top-left rounded-sm bg-white shadow-md ring-1 ring-black/5"
        style={{ width: A4_W, height, transform: `scale(${scale})` }}
      />
    </div>
  );
});
