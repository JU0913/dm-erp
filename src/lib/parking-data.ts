import 'server-only';
import type { Request, Unit } from '@/lib/parking';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
export async function readFormId(supabase: Client): Promise<string | null> {
  const { data, error } = await supabase.from('parking_forms').select('id').is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error('주차증 양식을 읽지 못했습니다.');
  return data?.id ?? null;
}
/** 그 달까지 저장한 신청서. 최근 달부터. */
export async function readRequests(supabase: Client): Promise<{ month: string; request: Request }[]> {
  const { data, error } = await supabase.from('parking_requests').select('month, request').is('deleted_at', null).order('month', { ascending: false }).limit(60);
  if (error) throw new Error('주차증 신청서를 읽지 못했습니다.');
  return data as { month: string; request: Request }[];
}
export async function readUnitRows(supabase: Client): Promise<Unit[]> {
  const { data, error } = await supabase.from('parking_units').select('id, name, fee, quota, indoor, until_month').is('deleted_at', null).order('created_at').order('name');
  if (error) throw new Error('호수별 주차 대수를 읽지 못했습니다.');
  return data;
}
