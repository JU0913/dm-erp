'use client';

import Link from 'next/link';
import { usePathname, useSearchParams } from 'next/navigation';
import { primaryButton, secondaryButton } from '@/components/ui/styles';

/** 세로가 기본이고, 표가 넓으면 가로로 바꿔 인쇄한다. */
export function Orientation({ landscape }: { landscape: boolean }) {
  const path = usePathname();
  const params = new URLSearchParams(useSearchParams());
  if (landscape) params.delete('o'); else params.set('o', 'l');
  return <Link href={`${path}?${params}`} replace className={secondaryButton}>{landscape ? '세로로 바꾸기' : '가로로 바꾸기'}</Link>;
}

export function PrintBar({ landscape }: { landscape?: boolean }) {
  return (
    <div className="no-print sticky top-0 z-10 flex items-center justify-center gap-2 border-b border-stone-200 bg-white p-3">
      {landscape !== undefined && <Orientation landscape={landscape} />}
      <button type="button" onClick={() => window.print()} className={primaryButton}>인쇄</button>
      <button type="button" onClick={() => window.close()} className={secondaryButton}>닫기</button>
      <span className="hidden text-sm text-stone-600 sm:inline">인쇄 창에서 &lsquo;PDF로 저장&rsquo;을 고르면 파일로도 남길 수 있습니다.</span>
    </div>
  );
}
