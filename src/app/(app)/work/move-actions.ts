'use server';

import { revalidatePath } from 'next/cache';
import { VIEWS } from '@/config/views';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { readWorkRecord } from '@/lib/work-data';

/** 단계판에서 칸을 옮긴다. 완료는 확인한 근거가 있어야 해서 여기서 바꾸지 않는다. */
export async function moveWork(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const record = await readWorkRecord(supabase, String(form.get('id')));
  const to = String(form.get('to'));
  const view = record && VIEWS[record.menu];
  if (!record || view?.kind !== 'board') return fail(SAVE_FAILED);
  if (record.status === '완료') return fail('완료한 기록입니다. 완료를 먼저 취소해 주세요.');
  if (!(view.by ? view.columns! : ['예정', '진행 중', '보류']).includes(to)) return fail('옮길 칸을 다시 골라 주세요.');
  const { data, error } = await supabase.from('work_records').update(view.by ? { data: { ...record.data, [view.by]: to } } : { status: to }).eq('id', record.id).neq('status', '완료').is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message: '옮겼습니다.' };
}
