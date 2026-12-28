import 'server-only';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
export type OfficeDocKey = 'policy' | 'goals' | 'org' | 'staff-order';
export type OfficeDoc = { id: string; key: OfficeDocKey; year: number | null; effective_on: string; body: unknown; created_at: string };
/** 최근에 저장한 것부터. 첫 줄이 지금 쓰는 내용이다. */
export async function readOfficeDocs(supabase: Client, key: OfficeDocKey, year?: number): Promise<OfficeDoc[]> {
  let query = supabase.from('office_docs').select('id, key, year, effective_on, body, created_at').eq('key', key).is('deleted_at', null);
  if (year) query = query.eq('year', year);
  const { data, error } = await query.order('created_at', { ascending: false }).limit(100);
  if (error) throw new Error('저장한 내용을 읽지 못했습니다.');
  return data as OfficeDoc[];
}
export async function addOfficeDoc(supabase: Client, doc: { key: OfficeDocKey; year?: number; effective_on: string; body: object }): Promise<boolean> {
  return !(await supabase.from('office_docs').insert({ year: null, ...doc })).error;
}
