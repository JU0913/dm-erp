import 'server-only';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { createClient } from '@/lib/supabase/server';

type Table = 'company_profiles' | 'brand_assets' | 'bank_accounts';

/** 새 시행일 행을 추가한다. 같은 시행일이 있으면 대체 여부를 먼저 묻는다. */
export async function addVersion(table: Table, path: string, form: FormData, values: Record<string, unknown>): Promise<ActionState> {
  const effective_from = String(form.get('effective_from') ?? '');
  if (!isDate(effective_from)) return fail('시행일을 입력해 주세요.');

  const supabase = await createClient();
  let same = supabase.from(table).select('id').eq('effective_from', effective_from).is('deleted_at', null);
  if (table === 'bank_accounts') same = same.eq('purpose', String(values.purpose));
  const { data: existing, error: readError } = await same;
  if (readError) return fail(SAVE_FAILED);
  if (existing.length > 0 && form.get('replace') !== 'yes') {
    return { ok: false, confirmReplace: true, message: '같은 시행일로 등록한 기록이 이미 있습니다. 아래를 체크하고 다시 저장하면 대체합니다.' };
  }

  const { data, error } = await supabase.from(table).insert({ ...values, effective_from }).select('id').single();
  if (error) return fail(SAVE_FAILED);
  revalidatePath(path);
  redirect(`${path}?id=${data.id}`);
}

export async function cancelVersion(table: Table, path: string, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from(table).update({ deleted_at: new Date().toISOString() })
    .eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath(path);
  redirect(path);
}
