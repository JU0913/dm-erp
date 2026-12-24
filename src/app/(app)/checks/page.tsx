import { Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { CheckTable } from '@/components/office/check-table';
import { Metrics, PageHead } from '@/components/ui/board';
import { Loading } from '@/components/ui/split-view';
import { fitPage, secondaryButton } from '@/components/ui/styles';
import { CHECK_GROUPS } from '@/config/checks';
import { requireUser } from '@/lib/auth';
import { isBad, type CheckRow } from '@/lib/checks';
import { addDays } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { readCheckRows, readWork } from '@/lib/work-data';

export const metadata: Metadata = { title: '검사·점검 통합현황 | 디엠 ERP' };
type Params = Promise<{ g?: string; s?: string }>;
const PATH = '/checks';

async function Checks({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const supabase = await createClient();
  const rows = await readCheckRows(supabase, await readWork(supabase));
  const states: Record<string, { label: string; test: (r: CheckRow) => boolean; alert?: boolean }> = {
    late: { label: '기한 지남', test: (r) => Boolean(r.next && r.next < today), alert: true },
    soon: { label: '30일 안', test: (r) => Boolean(r.next && r.next >= today && r.next <= addDays(today, 30)) },
    bad: { label: '조치·확인 필요', test: isBad, alert: true },
    none: { label: '예정일 없음', test: (r) => !r.next && !r.hidden },
  };
  const group = CHECK_GROUPS.find((g) => g.key === params.g);
  const state = Object.hasOwn(states, params.s ?? '') ? states[params.s!] : undefined;
  const shown = rows.filter((r) => (!group || r.group === group.key) && (!state || state.test(r)));
  const chip = (on: boolean) => `inline-flex min-h-9 items-center rounded-full border px-3 ${on ? 'border-orange-600 bg-orange-50 font-medium text-orange-800' : 'border-stone-300 bg-white hover:bg-stone-50'}`;
  return (
    <div className={fitPage}>
      <PageHead title="검사·점검 통합현황"
        actions={<><nav aria-label="분류" className="flex flex-wrap gap-2 text-sm">
        <Link href={PATH} className={chip(!group && !state)}>전체</Link>
        {CHECK_GROUPS.map((g) => <Link key={g.key} href={`${PATH}?g=${g.key}`} className={chip(group?.key === g.key)}>{g.label}</Link>)}
        {state && <span className={chip(true)}>{state.label}만 보는 중</span>}
      </nav>
          <a href={`/print/checks${group ? `?g=${group.key}` : ''}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />현황표 인쇄</a></>} />
      <Metrics label="검사 현황" items={[{ label: '관리 항목', value: rows.length, unit: '건', href: PATH }, ...Object.entries(states).map(([key, s]) => ({ label: s.label, value: rows.filter(s.test).length, unit: '건', alert: s.alert, href: `${PATH}?s=${key}` }))]} />
      <section aria-label="검사 목록" className="overflow-hidden rounded-2xl border border-stone-200 bg-white fit:min-h-0 fit:flex-1 fit:overflow-y-auto">
        {shown.length ? <CheckTable rows={shown} today={today} grouped /> : <p className="px-4 py-10 text-center text-sm text-stone-600">해당하는 항목이 없습니다.</p>}
      </section>
    </div>
  );
}
export default function ChecksPage(props: { searchParams: Params }) { return <Loading><Checks {...props} /></Loading>; }
