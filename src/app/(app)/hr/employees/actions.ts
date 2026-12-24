'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { readSheet } from 'read-excel-file/node';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate, readFields } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { ACCOUNT_FIELDS, checkEmployee, PAY_FIELDS, SEVERANCE_FIELDS, readSheetRows, RESIDENT_NO_ERROR } from '@/lib/employees';
import { checkPaper, EXTRA_FIELDS, extraFields, paperFields } from '@/lib/papers';
import { createClient } from '@/lib/supabase/server';

const PATH = '/hr/employees';
/** 근무 구분이 바뀌면 교육 화면과 할 일도 달라진다. */
const refresh = () => { for (const path of [PATH, '/training', '/training/plan', '/training/settings', '/tasks', '/']) revalidatePath(path); };
const isAdmin = async () => (await requireUser()).role === 'admin';

function explain(message: string): string {
  if (message.includes('employees_name_hired_key')) return '이름과 입사일이 같은 직원이 이미 있습니다.';
  if (message.includes('employees_user_key')) return '그 로그인 계정은 이미 다른 직원에게 연결되어 있습니다.';
  if (message.includes('row-level security')) return '권한이 없습니다. 설정 → 사용자·권한에서 지정받아야 합니다.';
  return SAVE_FAILED;
}

const BAD_ACCOUNT = '계좌번호는 숫자와 - 만 써서 6자 이상 입력해 주세요.';
const badAccount = (value: unknown) => Boolean(value) && !/^[0-9-]{6,30}$/.test(String(value));

/** 직원을 추가할 때 함께 적은 근로계약서, 급여, 계좌. 비워 둔 묶음은 null이다. */
function readExtra(form: FormData, hired: string) {
  const read = (part: keyof typeof EXTRA_FIELDS) => {
    const { values, error } = readFields(form, extraFields(part));
    const own = Object.fromEntries(Object.entries(values).map(([key, value]) => [key.slice(part.length + 1), value]));
    return { error, own: Object.values(own).some((v) => v !== null && v !== '' && v !== undefined) ? own : null };
  };
  const [contract, pay, account] = [read('contract'), read('pay'), read('account')];
  let error = contract.error ?? pay.error ?? account.error;
  if (!error && contract.own) error = contract.own.contract_type ? checkPaper('contract', { ...contract.own, start_on: hired }, hired) : '근로계약서를 함께 적으려면 계약 종류를 골라 주세요.';
  if (!error && pay.own && !pay.own.base_pay) error = '급여를 함께 적으려면 기본급을 입력해 주세요.';
  if (!error && badAccount(account.own?.account_no)) error = BAD_ACCOUNT;
  if (!error && [contract.own?.place, pay.own?.note].some((v) => hasResidentNo(String(v ?? '')))) error = RESIDENT_NO_ERROR;
  return { error, contract: contract.own, pay: pay.own, account: account.own };
}

export async function saveEmployee(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim() || null;
  const row = Object.fromEntries(['name', 'department', 'position', 'duty', 'hired_on', 'left_on', 'work_kind', 'birth', 'address', 'phone', 'note'].map((k) => [k, text(k)]));
  const invalid = checkEmployee(row);
  if (invalid) return fail(invalid);

  const supabase = await createClient();
  const item = { ...row, id: text('id'), user_id: text('user_id'), site_id: text('site_id') };
  if (!item.id) {
    const extra = readExtra(form, String(row.hired_on));
    if (extra.error) return fail(extra.error);
    const { data, error } = await supabase.rpc('register_employee', { item, contract: extra.contract, pay: extra.pay, account: extra.account });
    if (error) return fail(explain(error.message));
    refresh();
    redirect(`${PATH}?id=${data}`);
  }
  const { data, error } = await supabase.rpc('save_employees', { rows: [item] });
  if (error) return fail(explain(error.message));
  refresh();
  redirect(`${PATH}?id=${data[0]}`);
}

export async function importEmployees(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return fail('엑셀 파일을 골라 주세요.');
  if (file.size > 2 * 1024 * 1024) return fail('2MB보다 큰 파일은 올릴 수 없습니다.');

  let sheet: unknown[][];
  try {
    sheet = await readSheet(Buffer.from(await file.arrayBuffer()));
  } catch {
    return fail('엑셀 파일(.xlsx)을 읽지 못했습니다. 암호가 걸려 있거나 .xls 형식이면 .xlsx로 다시 저장해 주세요.');
  }
  const { rows, errors } = readSheetRows(sheet);
  if (errors.length) return fail(`저장하지 않았습니다.\n${errors.slice(0, 10).join('\n')}${errors.length > 10 ? `\n외 ${errors.length - 10}건` : ''}`);

  const supabase = await createClient();
  const { data: existing, error: readError } = await supabase.from('employees').select('name, hired_on').is('deleted_at', null);
  if (readError) return fail(SAVE_FAILED);
  const known = new Set(existing.map((e) => `${e.name}|${e.hired_on}`));
  const fresh = rows.filter((r) => !known.has(`${r.name}|${r.hired_on}`));
  if (fresh.length === 0) return fail('모두 이미 등록된 직원입니다. 바뀐 내용은 직원 화면에서 고쳐 주세요.');

  const { error } = await supabase.rpc('save_employees', { rows: fresh });
  if (error) return fail(explain(error.message));
  refresh();
  const skipped = rows.length - fresh.length;
  return { ok: true, message: `${fresh.length}명을 등록했습니다.${skipped ? ` 이미 있는 ${skipped}명은 건드리지 않았습니다.` : ''}` };
}

export async function deleteEmployee(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('employees').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath(PATH);
  redirect(PATH);
}

/** 계좌와 퇴직금은 같은 표에 있지만 화면이 나뉘어 있어 보낸 쪽만 고친다. */
export async function savePayroll(part: 'account' | 'severance', _prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const severance = part === 'severance';
  const { values, error: invalid } = readFields(form, severance ? SEVERANCE_FIELDS : ACCOUNT_FIELDS);
  if (invalid) return fail(invalid);
  if (!severance && badAccount(values.account_no)) return fail(BAD_ACCOUNT);
  if (severance) {
    if ((values.severance_status === '정산 완료') !== Boolean(values.severance_settled_on)) return fail('퇴직할 때의 정산일은 정산 완료일 때만, 꼭 함께 입력해 주세요. 중간정산은 중간정산 칸에 적습니다.');
    if (values.interim_note && !values.interim_settled_on) return fail('중간정산한 날을 입력해 주세요.');
    if (hasResidentNo(String(values.interim_note ?? ''))) return fail(RESIDENT_NO_ERROR);
    if (values.interim_settled_on && values.severance_settled_on && String(values.interim_settled_on) > String(values.severance_settled_on)) return fail('중간정산한 날은 퇴직할 때의 정산일보다 뒤일 수 없습니다.');
  }
  const id = String(form.get('id'));
  const supabase = await createClient();
  const { data: updated, error: updateError } = await supabase.from('employee_payroll').update(values).eq('id', id).select('id');
  if (updateError) return fail(explain(updateError.message));
  if (!updated.length) {
    const { error } = await supabase.from('employee_payroll').insert({ id, ...values });
    if (error) return fail(explain(error.message));
  }
  revalidatePath(PATH);
  redirect(`${PATH}?id=${id}&tab=${severance ? 'severance' : 'pay'}`);
}

/** 근로계약서나 퇴사(사직서)를 적는다. 퇴사를 적으면 직원의 퇴직일도 함께 바꾼다. */
export async function savePaper(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const kind = form.get('kind') === 'resign' ? 'resign' : 'contract';
  const { values, error: invalid } = readFields(form, paperFields(kind));
  if (invalid) return fail(invalid);
  if (hasResidentNo(`${values.place ?? ''} ${values.note ?? ''}`)) return fail(RESIDENT_NO_ERROR);
  const employee_id = String(form.get('employee_id'));
  const supabase = await createClient();
  const { data: employee } = await supabase.from('employees').select('hired_on').eq('id', employee_id).is('deleted_at', null).maybeSingle();
  if (!employee) return fail(SAVE_FAILED);
  const wrong = checkPaper(kind, values, employee.hired_on);
  if (wrong) return fail(wrong);
  const id = String(form.get('id') ?? '');
  const { data, error } = id
    ? await supabase.from('employee_papers').update(values).eq('id', id).eq('kind', kind).is('deleted_at', null).select('id')
    : await supabase.from('employee_papers').insert({ ...values, employee_id, kind }).select('id');
  if (error || !data.length) return fail(explain(error?.message ?? ''));
  if (kind === 'resign') {
    const { data: left, error: failed } = await supabase.from('employees').update({ left_on: values.end_on }).eq('id', employee_id).select('id');
    if (failed || !left.length) return fail('퇴사 기록은 저장했지만 직원의 퇴직일을 바꾸지 못했습니다. 기본정보에서 퇴직일을 고쳐 주세요.');
  }
  refresh();
  revalidatePath('/hr/leave', 'layout');
  redirect(`${PATH}?id=${employee_id}&tab=papers`);
}

export async function deletePaper(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('employee_papers').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath(PATH);
  return { ok: true, message: '삭제했습니다.' };
}

export async function addPay(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const { values, error: invalid } = readFields(form, PAY_FIELDS);
  if (invalid) return fail(invalid);
  if (hasResidentNo(String(values.note))) return fail(RESIDENT_NO_ERROR);
  const effective_from = String(form.get('effective_from') ?? '');
  if (!isDate(effective_from)) return fail('적용일을 입력해 주세요.');
  const employee_id = String(form.get('id'));
  const supabase = await createClient();
  const { data: same } = await supabase.from('employee_pay').select('id').eq('employee_id', employee_id).eq('effective_from', effective_from).is('deleted_at', null);
  if (same?.length && form.get('replace') !== 'yes') {
    return { ok: false, confirmReplace: true, message: '같은 적용일의 급여가 이미 있습니다. 아래를 체크하고 다시 저장하면 대체합니다.' };
  }
  const { error } = await supabase.from('employee_pay').insert({
    ...values, fixed_overtime_pay: values.fixed_overtime_pay ?? 0, other_allowance: values.other_allowance ?? 0, employee_id, effective_from,
  });
  if (error) return fail(explain(error.message));
  revalidatePath(PATH);
  redirect(`${PATH}?id=${employee_id}&tab=pay`);
}

export async function cancelPay(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('employee_pay').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath(PATH);
  return { ok: true, message: '취소했습니다.' };
}
