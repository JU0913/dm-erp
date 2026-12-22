'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

const WIDTH = 794; // 210mm를 96dpi로 바꾼 값
const HEIGHT = 1123;

/** A4 문서를 부모 폭에 맞춰 줄여서 보여준다. 문서 안의 스크립트는 실행되지 않는다. */
export function A4Preview({ html, title }: { html: string; title: string }) {
  const box = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const [scale, setScale] = useState(0);
  const [height, setHeight] = useState(HEIGHT);
  const measure = useCallback(() => {
    const body = frame.current?.contentDocument?.body;
    if (body) setHeight(Math.max(HEIGHT, body.scrollHeight));
  }, []);

  useEffect(() => {
    if (!box.current) return;
    const observer = new ResizeObserver(([entry]) => setScale(Math.min(1, entry.contentRect.width / WIDTH)));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={box} className="w-full overflow-hidden" style={{ height: height * scale }}>
      <iframe ref={frame} title={title} srcDoc={html} sandbox="allow-same-origin" onLoad={measure} tabIndex={-1}
        className="origin-top-left bg-white outline -outline-offset-1 outline-stone-300" style={{ width: WIDTH, height, transform: `scale(${scale})` }} />
    </div>
  );
}
