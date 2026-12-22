'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { readFields, SITE_FIELDS } from '@/lib/company';
import { createClient } from '@/lib/supabase/server';

const PATH = '/business/sites';

export async function saveSite(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { values, error: invalid } = readFields(form, SITE_FIELDS);
  if (invalid) return fail(invalid);
  if (values.opened_on && values.closed_on && values.closed_on < values.opened_on) return fail('폐쇄일은 개설일보다 빠를 수 없습니다.');

  const id = String(form.get('id') ?? '');
  const supabase = await createClient();
  const table = supabase.from('sites');
  const { data, error } = await (id ? table.update(values).eq('id', id) : table.insert(values)).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout'); // 상단 바에도 사업장 이름이 나온다.
  redirect(`${PATH}?id=${data[0].id}`);
}
