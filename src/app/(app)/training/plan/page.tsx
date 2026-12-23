import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Loading } from '@/components/ui/split-view';
import { card, primaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { TRAINING_START, withoutTargets, yearPlan, type PlanItem } from '@/lib/training';
import { readTraining } from '@/lib/training-data';
import { Stepper } from '../../hr/leave/leave-header';

export const metadata: Metadata = { title: '연간 교육 일정표 | 디엠 ERP' };
const PATH = '/training/plan';
const FIRST = Number(TRAINING_START.slice(0, 4));
const TONE: Record<PlanItem['state'], string> = {
  실시: 'bg-green-100 text-green-800', 예정: 'bg-orange-100 text-orange-800', 계획: 'bg-stone-100 text-stone-600', 늦음: 'bg-red-100 text-red-800',
};

async function Plan({ searchParams }: { searchParams: Promise<{ y?: string }> }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const today = todayInSeoul();
  const wanted = Number((await searchParams).y);
  const year = Number.isInteger(wanted) && wanted >= FIRST && wanted <= 2099 ? wanted : Math.max(FIRST, Number(today.slice(0, 4)));
  const data = await readTraining(await createClient());
  const items = yearPlan({ ...data, year, today });
  const missing = withoutTargets(data.courses, data.people);
  const step = (y: number) => (y < FIRST || y > 2099 ? undefined : { href: `${PATH}?y=${y}`, label: `${y}년` });
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">연간 교육 일정표</h1>
          <p className="mt-1 text-sm text-stone-600">교육을 누르면 기록할 수 있습니다. 날짜를 정했으면 예정으로 적어 두세요.</p>
        </div>
        <Stepper label={`${year}년`} prev={step(year - 1)} next={step(year + 1)} />
      </div>
      <Link href={`/documents/new?plan=${year}`} className={primaryButton}>연간 교육계획서 만들기 · 인쇄</Link>
      {missing.length > 0 && (
        <p className="rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900">
          <strong>{missing.map((c) => c.name).join(', ')}</strong>은(는) 대상이 없어 일정에 넣지 못했습니다. <Link href="/training/settings" className="font-medium underline">교육 대상·기준</Link>에서 해당하는 직원을 정해 주세요.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
          const rows = items.filter((i) => i.month === m);
          return (
            <section key={m} aria-label={`${m}월`} className={`${card} ${today.startsWith(`${year}-${String(m).padStart(2, '0')}`) ? 'ring-2 ring-orange-500' : ''}`}>
              <h2 className="mb-2 font-semibold">{m}월</h2>
              {rows.length === 0 && <p className="text-sm text-stone-500">교육이 없습니다.</p>}
              <ul className="divide-y divide-stone-100 text-sm">
                {rows.map((r, n) => (
                  <li key={n}>
                    <Link href={r.href} className="flex min-h-11 items-start justify-between gap-3 py-2.5 hover:text-orange-700">
                      <span className="min-w-0"><span className="block font-medium">{r.course.name}</span><span className="block text-stone-600">{r.detail}</span><span className="block text-stone-500">{r.when}</span></span>
                      <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${TONE[r.state]}`}>{r.state}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </div>
  );
}

export default function PlanPage(props: { searchParams: Promise<{ y?: string }> }) {
  return <Loading><Plan {...props} /></Loading>;
}
