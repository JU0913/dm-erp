import { Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PageHead } from '@/components/ui/board';
import { Badge, Loading } from '@/components/ui/split-view';
import { secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { safetyPlan } from '@/lib/safety-plan';
import { createClient } from '@/lib/supabase/server';
import { readTraining } from '@/lib/training-data';
import { readWork } from '@/lib/work-data';

export const metadata: Metadata = { title: '안전보건 연간계획 | 디엠 ERP' };
type Params = Promise<{ y?: string }>;

async function Plan({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { y } = await searchParams;
  const today = todayInSeoul();
  const now = Number(today.slice(0, 4));
  const year = [now - 1, now, now + 1].find((n) => n === Number(y)) ?? (today.slice(5, 7) === '12' ? now + 1 : now);
  const supabase = await createClient();
  const [records, training] = await Promise.all([readWork(supabase), readTraining(supabase)]);
  const months = safetyPlan({ records, training, year, today });
  const all = months.flatMap((m) => m.items);
  return (
    <div className="space-y-4">
      <PageHead title="안전보건 연간계획" sub={`${year}년 ${all.length}건 중 ${all.filter((i) => i.state === '완료').length}건 마침`} actions={<>
        <nav aria-label="연도" className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5 text-sm">{[now - 1, now, now + 1].map((n) => <Link key={n} href={`/safety/plan?y=${n}`} aria-current={n === year ? 'true' : undefined} className={`inline-flex min-h-9 items-center rounded-lg px-3 ${n === year ? 'bg-stone-800 font-semibold text-white' : 'hover:bg-stone-100'}`}>{n}년</Link>)}</nav>
        <a href={`/print/safety?doc=plan&y=${year}&o=l`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />인쇄</a></>} />
      <p className="text-sm text-stone-600">교육, 검사, 측정, 검진, 위험성평가처럼 기한을 적어 둔 안전보건 일이 달마다 저절로 모입니다. 매일 하는 TBM과 순회점검은 횟수만 셉니다.</p>
      <ol className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,17rem),1fr))] gap-3">
        {months.map((m) => { const thisMonth = today.startsWith(`${year}-${String(m.month).padStart(2, '0')}`); return (
          <li key={m.month} className={`overflow-hidden rounded-2xl border bg-white ${thisMonth ? 'border-orange-500' : 'border-stone-200'}`}>
            <h2 className={`flex min-h-10 items-center justify-between px-4 font-semibold ${thisMonth ? 'bg-orange-50 text-orange-800' : 'border-b border-stone-100'}`}>{m.month}월<span className="text-xs font-normal text-stone-600">{m.daily || `${m.items.length}건`}</span></h2>
            {m.items.length ? <ul className="divide-y divide-stone-100 text-sm">{m.items.map((i) => <li key={i.key}><Link href={i.href} className="flex min-h-10 items-center gap-2 px-4 py-1.5 hover:bg-orange-50"><span className="min-w-0 flex-1"><span className="block truncate">{i.title}</span><span className="block truncate text-xs text-stone-500">{[i.kind, i.when].filter(Boolean).join(' · ')}</span></span><Badge tone={i.state === '늦음' ? '기한 지남' : i.state}>{i.state}</Badge></Link></li>)}</ul> : <p className="px-4 py-5 text-center text-sm text-stone-500">계획한 일이 없습니다.</p>}
          </li>); })}
      </ol>
    </div>
  );
}
export default function PlanPage(props: { searchParams: Params }) { return <Loading><Plan {...props} /></Loading>; }
