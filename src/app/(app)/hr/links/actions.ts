'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { driveUrl, isSpot, readLines } from '@/lib/drive-links';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { createClient } from '@/lib/supabase/server';

const refresh = () => revalidatePath('/hr', 'layout');
export async function saveLink(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const [spot, name, url] = [form.get('spot'), String(form.get('name') ?? '').trim(), driveUrl(String(form.get('url') ?? ''))];
  if (!isSpot(spot) || !name || name.length > 100) return fail('보이는 곳과 이름을 적어 주세요.');
  if (!url) return fail('구글드라이브 주소가 아닙니다. 드라이브에서 파일을 오른쪽 클릭하고 공유 → 링크 복사를 누른 뒤 붙여 넣어 주세요.');
  if (hasResidentNo(name)) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const id = String(form.get('id') ?? '');
  const { data, error } = id ? await supabase.from('drive_links').update({ spot, name, url }).eq('id', id).is('deleted_at', null).select('id') : await supabase.from('drive_links').insert({ spot, name, url }).select('id');
  if (error || !data.length) return fail(error?.code === '23505' ? '이미 연결한 주소입니다.' : SAVE_FAILED);
  refresh();
  return { ok: true, message: `'${name}'을(를) 연결했습니다.` };
}
export async function pasteLinks(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { links, bad } = readLines(String(form.get('lines') ?? '').slice(0, 20_000));
  if (bad.length) return fail(`${bad.join(', ')}번째 줄을 읽지 못했습니다. '보이는 곳 | 이름 | 주소' 모양인지 확인해 주세요.`);
  if (!links.length) return fail('붙여 넣은 내용이 없습니다.');
  if (links.some((l) => hasResidentNo(l.name))) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const { data: old } = await supabase.from('drive_links').select('url').is('deleted_at', null);
  const fresh = links.filter((l, i) => !old?.some((o) => o.url === l.url) && links.findIndex((x) => x.url === l.url) === i);
  if (fresh.length && (await supabase.from('drive_links').insert(fresh)).error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `${fresh.length}개를 연결했습니다.${links.length > fresh.length ? ` 이미 있는 ${links.length - fresh.length}개는 그대로 두었습니다.` : ''}` };
}
export async function deleteLink(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { data, error } = await (await createClient()).from('drive_links').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '연결을 지웠습니다. 드라이브의 파일은 그대로 있습니다.' };
}
