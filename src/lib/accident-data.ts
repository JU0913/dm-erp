import 'server-only';
import type { Accident } from '@/lib/accidents';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
/** 지정받지 않은 사람에게는 빈 목록이다(RLS). */
export async function readAccidents(supabase: Client): Promise<Accident[]> {
  const { data, error } = await supabase.from('accidents')
    .select('id, employee_id, victim, occurred_on, occurred_time, place, injury, description, cause, prevention, absence, rest_days, claim, applied_on, decided_on, reported_on, evidence, note')
    .is('deleted_at', null).order('occurred_on', { ascending: false }).order('id').limit(1000);
  if (error) throw new Error('산업재해 기록을 읽지 못했습니다.');
  return data as Accident[];
}
/** 해마다 산재로 센 건수. 내용은 볼 수 없어도 건수는 관리자가 안다. */
export async function readAccidentYears(supabase: Client): Promise<Map<number, number>> {
  const { data, error } = await supabase.rpc('accident_years');
  if (error) throw new Error('산업재해 건수를 읽지 못했습니다.');
  return new Map((data as { year: number; count: number }[]).map((r) => [r.year, r.count]));
}
