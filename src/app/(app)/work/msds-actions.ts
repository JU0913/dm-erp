'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { productName } from '@/lib/msds';
import { createClient } from '@/lib/supabase/server';
import { readWorkRecord } from '@/lib/work-data';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

/** MSDS 파일 하나를 제품에 붙인다. 'new'면 파일 이름으로 새 제품을 만든다. 화면이 하나씩 차례로 부른다. */
export async function addMsds(form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const target = String(form.get('target') ?? '');
  const upload = await readUpload(form, true);
  if (!upload) return fail('파일을 골라 주세요.');
  if ('error' in upload) return fail(upload.error);
  const record = target === 'new' ? null : await readWorkRecord(supabase, target);
  if (target !== 'new' && record?.menu !== 'msds') return fail(SAVE_FAILED);
  const stored = await putFile(supabase, 'msds', upload);
  if (!stored) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  let id = record?.id;
  if (!id) {
    const { data, error } = await supabase.from('work_records').insert({ menu: 'msds', title: productName(upload.name), status: '사용 중' }).select('id').single();
    if (error) return fail(SAVE_FAILED);
    id = data.id as string;
  }
  if (!(await attachFile(supabase, id, stored))) return fail(SAVE_FAILED);
  revalidatePath('/work/msds');
  return { ok: true, message: '올렸습니다.' };
}
