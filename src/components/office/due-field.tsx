'use client';

import { useEffect, useRef, useState } from 'react';
import { taxDue } from '@/lib/taxes';

/** 마감일. 같은 폼의 업무 이름이 '12월분 원천세 납부'처럼 기한이 정해진 세금이면 그날로 맞춘다. 사람이 고치면 그대로 둔다. */
export function DueField({ today, off, className, value = '', label }: { /** 바깥에 칸 이름이 없을 때만. */ label?: string; today: string; off: string[]; className: string; value?: string }) {
  const ref = useRef<HTMLInputElement>(null);
  const touched = useRef(false);
  const [filled, setFilled] = useState(false);
  useEffect(() => {
    const form = ref.current?.form;
    const title = form?.elements.namedItem('title');
    if (!form || !(title instanceof HTMLInputElement)) return;
    const sync = () => {
      if (touched.current || !ref.current) return;
      const day = taxDue(title.value, today, off);
      if (day) ref.current.value = day;
      setFilled((was) => { if (was && !day && ref.current) ref.current.value = value; return Boolean(day); });
    };
    const reset = () => { touched.current = false; setFilled(false); };
    title.addEventListener('input', sync);
    form.addEventListener('reset', reset);
    return () => { title.removeEventListener('input', sync); form.removeEventListener('reset', reset); };
  }, [today, off, value]);
  return (
    <>
      <input ref={ref} name="due_on" type="date" required defaultValue={value} aria-label={label} onChange={() => { touched.current = true; setFilled(false); }} className={className} />
      {filled && <p role="status" className="order-last col-span-full text-xs text-stone-600">원천세·지방소득세 기한(다음 달 10일, 쉬는 날이면 다음 평일)으로 맞췄습니다. 반기별로 내면 고치세요.</p>}
    </>
  );
}
