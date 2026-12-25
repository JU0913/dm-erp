'use client';

import { useRef, useState } from 'react';
import { secondaryButton } from '@/components/ui/styles';

/** 코드를 통째로 복사한다. 브라우저가 복사를 막으면 전체를 골라 주고 직접 복사하게 한다. */
export function CopyCode({ code }: { code: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [message, setMessage] = useState('');
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setMessage('복사했습니다.');
    } catch {
      ref.current?.select();
      setMessage('파랗게 골라진 글자를 오른쪽 클릭하고 복사를 눌러 주세요.');
    }
  };
  return (
    <div className="mt-2 space-y-2">
      <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={copy} className={secondaryButton}>코드 복사</button><span role="status" className="text-sm text-green-700">{message}</span></div>
      <textarea ref={ref} readOnly aria-label="구글에 붙여 넣을 코드" rows={4} value={code} className="w-full rounded-xl border border-stone-300 bg-stone-50 p-3 font-mono text-xs" />
    </div>
  );
}
