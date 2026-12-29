'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

const EVERY = 2 * 60_000;
const GAP = 20_000;
/** 화면을 옮기거나 2분이 지나면 구글 캘린더와 맞춘다. 맞출지는 서버가 정한다. 새로 온 일정이 있으면 달력만 새로 그린다. */
export function CalendarSync() {
  const [pathname, router] = [usePathname(), useRouter()];
  const last = useRef(0);
  useEffect(() => {
    let gone = false;
    const run = async () => {
      if (document.hidden || Date.now() - last.current < GAP) return;
      last.current = Date.now();
      try {
        const response = await fetch('/api/calendar-sync', { method: 'POST' });
        if (response.ok && !response.redirected && (await response.json()).changed && !gone && ['/', '/tasks'].includes(pathname)) router.refresh();
      } catch { /* 인터넷이 끊겼으면 다음에 다시 맞춘다. */ }
    };
    void run();
    const timer = setInterval(run, EVERY);
    return () => { gone = true; clearInterval(timer); };
  }, [pathname, router]);
  return null;
}
