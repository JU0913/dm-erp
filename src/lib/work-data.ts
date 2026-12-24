import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { WORK_COLUMNS, type WorkFile, type WorkRecord } from '@/lib/work';

type Client = Awaited<ReturnType<typeof createClient>>;
const PAGE = 1000; // API가 한 번에 주는 최대 줄 수

/** 볼 수 있는 기록만 온다(RLS). 지정받지 않은 민감 영역은 빠진다. */
export async function readWork(supabase: Client, menu?: string): Promise<WorkRecord[]> {
  const rows: WorkRecord[] = [];
  for (;;) {
    let query = supabase.from('work_records').select(WORK_COLUMNS).is('deleted_at', null);
    if (menu) query = query.eq('menu', menu);
    const { data, error } = await query.order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error('관리대장을 읽지 못했습니다.');
    rows.push(...(data as unknown as WorkRecord[]));
    if (data.length < PAGE) return rows;
  }
}
export async function readWorkRecord(supabase: Client, id: string): Promise<WorkRecord | null> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const { data } = await supabase.from('work_records').select(WORK_COLUMNS).eq('id', id).is('deleted_at', null).maybeSingle();
  return data as unknown as WorkRecord | null;
}
export async function readWorkFiles(supabase: Client, recordId: string): Promise<WorkFile[]> {
  const { data, error } = await supabase.from('work_files').select('id, record_id, name, files(mime, size, storage_path)').eq('record_id', recordId).is('deleted_at', null).order('created_at');
  if (error) throw new Error('첨부파일을 읽지 못했습니다.');
  return data as unknown as WorkFile[];
}
/** 이 메뉴를 볼 수 있는지. 관리자라도 민감 영역은 지정받아야 한다. */
export async function canSeeWork(supabase: Client, menu: string): Promise<boolean> {
  return Boolean((await supabase.rpc('can_see_work', { menu })).data);
}
