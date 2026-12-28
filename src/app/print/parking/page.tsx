import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { ParkingSheet } from '@/components/parking/sheet';
import { requireUser } from '@/lib/auth';
import { sheets } from '@/lib/parking';
import { readFormId, readRequests } from '@/lib/parking-data';
import { createClient } from '@/lib/supabase/server';
import { PrintBar } from '../print-button';

export const metadata: Metadata = { title: '주차증 발급 신청서 | 디엠 ERP' };
type Params = Promise<{ m?: string }>;
const CSS = '@page { size: A4 portrait; margin: 0; } @media print { .sheet-box { margin: 0 !important; box-shadow: none !important; break-after: page; } .sheet-box:last-child { break-after: auto; } }';

async function Sheets({ searchParams }: { searchParams: Params }) {
  const { m } = await searchParams;
  if ((await requireUser()).role !== 'admin') return <div className="p-8"><NoAccess /></div>;
  const supabase = await createClient();
  const [formId, requests] = await Promise.all([readFormId(supabase), readRequests(supabase)]);
  const saved = requests.find((r) => r.month === m);
  if (!saved || !formId) return <p className="p-8 text-sm">저장한 신청서가 없습니다. 주차증 신청서 화면에서 저장하고 인쇄해 주세요.</p>;
  return (
    <>
      <style>{CSS}</style>
      <PrintBar />
      <div className="overflow-x-auto p-4 print:overflow-visible print:p-0">{sheets(saved.request.vehicles).map((list, i) => (
        // 296.9mm: 딱 297mm면 반올림 때문에 빈 종이가 끼는 프린터가 있다.
        <div key={i} className="sheet-box mx-auto mb-4 h-[296.9mm] w-[210mm] overflow-hidden bg-white shadow"><ParkingSheet formId={formId} request={saved.request} vehicles={list} label={`신청서 ${i + 1}장`} /></div>
      ))}</div>
    </>
  );
}
export default function PrintParkingPage(props: { searchParams: Params }) { return <Suspense fallback={<p className="p-8 text-sm">불러오는 중…</p>}><Sheets {...props} /></Suspense>; }
