'use client';

import { primaryButton, secondaryButton } from '@/components/ui/styles';

export function PrintBar() {
  return (
    <div className="no-print sticky top-0 z-10 flex items-center justify-center gap-2 border-b border-stone-200 bg-white p-3">
      <button type="button" onClick={() => window.print()} className={primaryButton}>인쇄</button>
      <button type="button" onClick={() => window.close()} className={secondaryButton}>닫기</button>
      <span className="hidden text-sm text-stone-600 sm:inline">인쇄 창에서 &lsquo;PDF로 저장&rsquo;을 고르면 파일로도 남길 수 있습니다.</span>
    </div>
  );
}
