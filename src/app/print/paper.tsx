import type { ReactNode } from 'react';
import { PrintBar } from './print-button';

/** 인쇄할 A4 종이. 세로가 기본이고 위의 단추로 가로로 바꾼다. */
export const Paper = ({ landscape = false, children }: { landscape?: boolean; children: ReactNode }) => (
  <>
    <style>{`@page { size: A4 ${landscape ? 'landscape' : 'portrait'}; margin: 12mm; } @media print { .paper { width: auto !important; min-height: 0 !important; margin: 0 !important; padding: 0 !important; box-shadow: none !important; } tr { break-inside: avoid; } thead { display: table-header-group; } }`}</style>
    <PrintBar landscape={landscape} />
    <div className="overflow-x-auto p-4 print:p-0"><article className="paper mx-auto bg-white p-[12mm] text-[13px] leading-relaxed text-black shadow" style={{ width: landscape ? '297mm' : '210mm', minHeight: landscape ? '210mm' : '297mm' }}>{children}</article></div>
  </>
);
export const cell = 'border border-stone-400 px-2 py-1.5 align-top';
export const head = `${cell} bg-stone-100 text-left font-semibold`;
