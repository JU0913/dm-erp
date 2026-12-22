'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { BANK_FIELDS, isDate, readFields } from '@/lib/company';
import { createClient } from '@/lib/supabase/server';
import { addVersion, cancelVersion } from '@/lib/versioned';

const PATH = '/corp/bank-accounts';

export async function addBankAccount(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { values, error } = readFields(form, BANK_FIELDS);
  if (error) return fail(error);
  if (!/^[0-9-]{6,30}$/.test(String(values.account_no))) return fail('계좌번호는 숫자와 - 만 써서 6자 이상 입력해 주세요.');
  return addVersion('bank_accounts', PATH, form, values);
}

export async function endBankAccount(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const id = String(form.get('id'));
  const ended_on = String(form.get('ended_on') ?? '');
  if (ended_on && !isDate(ended_on)) return fail('날짜를 확인해 주세요.');
  const supabase = await createClient();
  const { data, error } = await supabase.from('bank_accounts').update({ ended_on: ended_on || null }).eq('id', id).select('id');
  if (error || !data.length) return fail('저장하지 못했습니다. 종료일은 시행일보다 빠를 수 없습니다.');
  revalidatePath(PATH);
  redirect(PATH);
}

export async function cancelBankAccount(_prev: ActionState, form: FormData): Promise<ActionState> {
  return cancelVersion('bank_accounts', PATH, form);
}
