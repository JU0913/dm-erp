import 'server-only';
import { readAccidentYears } from '@/lib/accident-data';
import type { GoalInput } from '@/lib/safety';
import type { createClient } from '@/lib/supabase/server';
import { TRAINING_START, yearGroups } from '@/lib/training';
import { readTraining } from '@/lib/training-data';
import type { WorkRecord } from '@/lib/work';
import { canSeeWork, readCheckRows } from '@/lib/work-data';

type Client = Awaited<ReturnType<typeof createClient>>;
type Training = Awaited<ReturnType<typeof readTraining>>;
/** 그해 정기로 받는 교육을 마친 사람과 대상. 반기 교육은 지금 반기만 센다. */
export function trainingTotals({ courses, people, sessions }: Training, year: number, today: string) {
  // 교육 기록은 2027년부터 ERP에 적는다. 그 전 해는 셀 자료가 없다.
  if (`${year}-12-31` < TRAINING_START) return { done: 0, total: 0 };
  const rows = courses.filter((c) => c.is_active && c.cycle !== 'event').flatMap((c) => {
    const groups = yearGroups(c, people, sessions, year, today);
    return (c.cycle === 'half' ? groups.filter((g) => g.period.to >= today).slice(0, 1) : groups).flatMap((g) => g.rows);
  });
  return { done: rows.filter((r) => r.done).length, total: rows.length };
}
export async function readGoalInput(supabase: Client, records: WorkRecord[], year: number, today: string): Promise<GoalInput & { people: Training['people'] }> {
  const [years, training, checks, health] = await Promise.all([readAccidentYears(supabase), readTraining(supabase), readCheckRows(supabase, records), canSeeWork(supabase, 'health-checks')]);
  return { records, year, today, accidents: years.get(year) ?? 0, training: trainingTotals(training, year, today), health, checks, people: training.people };
}
