import type { Metadata } from 'next';
import { NoAccess } from '@/components/no-access';
import { Loading } from '@/components/ui/split-view';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { planSources, readPlan, templatePlan } from '@/lib/goal-plan';
import { readOfficeDocs } from '@/lib/office-docs';
import { createClient } from '@/lib/supabase/server';
import { readTraining } from '@/lib/training-data';
import { canSeeWork, readWork } from '@/lib/work-data';
import { PlanTable } from './plan-table';

export const metadata: Metadata = { title: '안전보건 세부추진계획 | 디엠 ERP' };
type Params = Promise<{ y?: string }>;

async function Plan({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { y } = await searchParams;
  const today = todayInSeoul();
  const now = Number(today.slice(0, 4));
  const supabase = await createClient();
  const docs = await readOfficeDocs(supabase, 'goals');
  const saved = (n: number) => { for (const d of docs) if (d.year === n) return readPlan((d.body as { plan?: unknown } | null)?.plan); return null; };
  // 12월에 아직 정하지 않았으면 다음 해 계획을 먼저 보여준다.
  const year = [now - 1, now, now + 1].find((n) => n === Number(y)) ?? (!saved(now) && today.slice(5, 7) === '12' ? now + 1 : now);
  const plan = saved(year);
  const [records, training, health] = await Promise.all([readWork(supabase), readTraining(supabase), canSeeWork(supabase, 'health-checks')]);
  return <PlanTable key={`${year}-${docs.find((d) => d.year === year)?.id}`} year={year} years={[now - 1, now, now + 1]} today={today} saved={Boolean(plan)} plan={plan ?? templatePlan()} sources={planSources(records, training, year, health)} />;
}
export default function PlanPage(props: { searchParams: Params }) { return <Loading><Plan {...props} /></Loading>; }
