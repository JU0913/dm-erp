'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { addOfficeDoc } from '@/lib/office-docs';
import { readStaffOrder } from '@/lib/staff';
import { createClient } from '@/lib/supabase/server';

export async function saveStaffOrder(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const body = readStaffOrder({ departments: form.getAll('departments'), ranks: form.getAll('ranks') });
  if (!(await addOfficeDoc(await createClient(), { key: 'staff-order', effective_on: todayInSeoul(), body }))) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message: '순서를 바꿨습니다.' };
}
