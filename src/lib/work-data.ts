import 'server-only';
import type { createClient } from '@/lib/supabase/server';
import { checkRows } from '@/lib/checks';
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
/** 모든 첨부의 이름만. 통합 현황판과 인허가 화면에서 쓴다. */
export async function readFileNames(supabase: Client): Promise<{ id: string; record_id: string; name: string }[]> {
  const rows: { id: string; record_id: string; name: string }[] = [];
  for (;;) {
    const { data, error } = await supabase.from('work_files').select('id, record_id, name').is('deleted_at', null).order('created_at').order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error('첨부파일을 읽지 못했습니다.');
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}
/** 점검·검사 현황 한 줄씩. 볼 수 없는 민감 메뉴는 이름만 나온다. */
export async function readCheckRows(supabase: Client, records: WorkRecord[]) {
  const [files, health] = await Promise.all([readFileNames(supabase), canSeeWork(supabase, 'health-checks')]);
  return checkRows(records, files, (menu) => menu !== 'health-checks' || health);
}
/** 고른 메뉴들의 첨부와 그 기록. 볼 수 없는 기록은 RLS가 뺀다. */
export async function readFilesOf(supabase: Client, menus: string[]): Promise<{ file: WorkFile; record: WorkRecord }[]> {
  const rows: { file: WorkFile; record: WorkRecord }[] = [];
  for (;;) {
    const { data, error } = await supabase.from('work_files').select(`id, record_id, name, files(mime, size, storage_path), work_records!inner(${WORK_COLUMNS}, deleted_at)`).in('work_records.menu', menus)
      .is('deleted_at', null).is('work_records.deleted_at', null).order('created_at').order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error('첨부파일을 읽지 못했습니다.');
    rows.push(...(data as unknown as (WorkFile & { work_records: WorkRecord })[]).map(({ work_records, ...file }) => ({ file, record: work_records })));
    if (data.length < PAGE) return rows;
  }
}
