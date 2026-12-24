'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export async function saveRepairStaff(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const value = Number(form.get('value'));
  if (!Number.isInteger(value) || value < 0 || value > 100) return fail('0명부터 100명까지 적을 수 있습니다.');
  const { data, error } = await (await createClient()).from('app_settings').update({ value }).eq('key', 'repair_staff').select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message: '바꿨습니다.' };
}
