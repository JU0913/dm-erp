import type { Metadata } from 'next';
import { Fragment, Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { CHECK_GROUPS } from '@/config/checks';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { corpName } from '@/lib/doc-engine/render';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { readCheckRows, readWork } from '@/lib/work-data';
import { cell, head, Paper } from '../paper';

export const metadata: Metadata = { title: '검사·점검 현황표 | 디엠 ERP' };
type Params = Promise<{ g?: string; o?: string }>;

async function Sheet({ searchParams }: { searchParams: Params }) {
  const { g, o } = await searchParams;
  if ((await requireUser()).role !== 'admin') return <div className="p-8"><NoAccess /></div>;
  const supabase = await createClient();
  const today = todayInSeoul();
  const [rows, companies] = await Promise.all([readWork(supabase).then((r) => readCheckRows(supabase, r)), supabase.from('company_profiles').select('legal_name, effective_from').is('deleted_at', null)]);
  const groups = CHECK_GROUPS.filter((x) => !g || x.key === g);
  return (
    <Paper landscape={o === 'l'}>
      <h1 className="text-center text-2xl font-bold">검사·점검 현황표</h1>
      <p className="mb-3 mt-4 flex justify-between"><span>{groups.length === 1 ? groups[0].label : '전체'}</span><span>{corpName(pickEffective(companies.data ?? [], today)?.legal_name ?? '')} · {formatDay(today)}</span></p>
      <table className="w-full border-collapse text-xs">
        <thead><tr>{['점검·검사', '대상', '예정일', '실시일', '결과', '증빙', '차기 검사일'].map((h) => <th key={h} className={head}>{h}</th>)}</tr></thead>
        <tbody>{groups.map((x) => <Fragment key={x.key}><tr><th colSpan={7} className={`${cell} bg-orange-50 text-left`}>{x.label}</th></tr>{rows.filter((r) => r.group === x.key).map((r) => (
          <tr key={r.key}><td className={cell}>{r.label}</td><td className={cell}>{r.title === r.label ? '' : r.title}</td>{[r.planned, r.done].map((d, i) => <td key={i} className={`${cell} whitespace-nowrap`}>{d}</td>)}<td className={cell}>{r.result}</td><td className={cell}>{r.evidence}</td><td className={`${cell} whitespace-nowrap`}>{r.next}</td></tr>
        ))}</Fragment>)}</tbody>
      </table>
    </Paper>
  );
}
export default function PrintChecksPage(props: { searchParams: Params }) { return <Suspense fallback={<p className="p-8 text-sm">불러오는 중…</p>}><Sheet {...props} /></Suspense>; }
