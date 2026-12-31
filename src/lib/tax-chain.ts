import 'server-only';
import { addDays } from '@/lib/dates';
import { readHolidays } from '@/lib/leave-data';
import { nextTax } from '@/lib/taxes';
import type { createClient } from '@/lib/supabase/server';
import type { WorkRecord } from '@/lib/work';

/** 매달 내는 원천세·지방소득세를 끝내면 다음 달 업무를 만든다. 같은 달 것이 이미 있으면 만들지 않는다. 실패해도 끝낸 것은 그대로다. */
export async function addNextTax(supabase: Awaited<ReturnType<typeof createClient>>, record: Pick<WorkRecord, 'menu' | 'title' | 'data' | 'risk' | 'owner_id'>, today: string): Promise<string | undefined> {
  if (record.menu !== 'taxes') return undefined;
  const off = (await readHolidays(supabase, addDays(today, -60), addDays(today, 120))).map((h) => h.day);
  const next = nextTax(record.title, record.data, today, off);
  if (!next) return undefined;
  const { data: same } = await supabase.from('work_records').select('id').eq('menu', 'taxes').eq('data->>type', next.type).eq('data->>period', next.period).is('deleted_at', null).limit(1);
  if (!same || same.length) return undefined;
  const { data: site } = await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  const { error } = await supabase.from('work_records').insert({ menu: 'taxes', title: next.title, due_on: next.due_on, risk: record.risk, owner_id: record.owner_id, data: { type: next.type, period: next.period, amount: null }, site_id: site?.id ?? null });
  return error ? undefined : next.title;
}
