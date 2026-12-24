'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import {
  CODES, codesFor, FIRST_YEAR, isEmployed, isExempt, LAST_YEAR, monthRange, OFF_CODES, planMonths, priorAccruals, readGrant, suggestGrant, type Code,
} from '@/lib/leave';
import { readEmployees, readEntries, readGrants, readHolidays } from '@/lib/leave-data';
import { createClient } from '@/lib/supabase/server';

const PATH = '/hr/leave';
const isAdmin = async () => (await requireUser()).role === 'admin';
const refresh = () => revalidatePath(PATH, 'layout');
const isYear = (year: number) => Number.isInteger(year) && year >= FIRST_YEAR && year <= LAST_YEAR;

/** 한 칸을 바꾼다. code가 null이면 출근(기록 지움). */
export async function setEntry(employeeId: string, day: string, code: Code | null): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  if (!isDate(day) || (code !== null && ![...CODES, ...OFF_CODES].includes(code))) return fail(SAVE_FAILED);
  const supabase = await createClient();
  if (code !== null) {
    const [employees, holidays] = await Promise.all([readEmployees(supabase, day, day), readHolidays(supabase, day, day)]);
    if (!codesFor(day, new Set(holidays.map((h) => h.day))).includes(code)) return fail(code === '휴' ? '휴일근무는 주말과 공휴일에만 적습니다.' : '주말과 공휴일에는 휴일근무만 적을 수 있습니다.');
    if (!employees.some((e) => e.id === employeeId && isEmployed(e, day))) return fail('재직 기간이 아닌 날입니다.');
  }
  const { error } = await supabase.rpc('save_leave_entries', { rows: [{ employee_id: employeeId, work_date: day, code }], overwrite: true });
  if (error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '' };
}

/** id는 '2027-01'(그 달) 또는 '2027'(그 해의 오늘 이후). */
export async function planEarlyLeave(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const [year, month] = String(form.get('id')).split('-').map(Number);
  if (!isYear(year) || (month !== undefined && !(month >= 1 && month <= 12))) return fail(SAVE_FAILED);
  const today = todayInSeoul();
  // 지나간 날의 빈칸은 실제로 출근한 날일 수 있어, 해 전체를 배정할 때는 오늘부터 채운다.
  const start = month === undefined && today > `${year}-01-01` ? today : `${year}-01-01`;
  if (start > `${year}-12-31`) return fail('이미 지난 해입니다. 달마다 배정해 주세요.');
  const months = month === undefined ? Array.from({ length: 12 }, (_, i) => i + 1).filter((m) => monthRange(year, m).to >= start) : [month];

  const supabase = await createClient();
  const to = monthRange(year, months.at(-1)!).to;
  const from = months[0] === 1 ? `${year - 1}-12-01` : monthRange(year, months[0] - 1).from;
  const [employees, holidays, entries] = await Promise.all([
    readEmployees(supabase, `${year}-01-01`, to), readHolidays(supabase, `${year - 1}-12-01`, `${year}-12-31`), readEntries(supabase, from, to),
  ]);
  if (!employees.length) return fail('등록한 직원이 없습니다. 직원 메뉴에서 먼저 등록해 주세요.');
  if (!holidays.some((h) => h.day >= `${year}-01-01`)) return fail(`${year}년 공휴일이 없습니다. 공휴일·기준에서 먼저 넣어 주세요.`);
  const rows = planMonths(year, months, employees, new Set(holidays.map((h) => h.day)), entries).filter((e) => e.work_date >= start);
  if (!rows.length) return fail('새로 배정할 날이 없습니다. 이미 배정되어 있습니다.');
  const { error } = await supabase.rpc('save_leave_entries', { rows, overwrite: false });
  if (error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `조기퇴근 ${rows.length}건을 배정했습니다.` };
}

export async function clearEarlyLeave(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const [year, month] = String(form.get('id')).split('-').map(Number);
  if (!isYear(year) || !(month >= 1 && month <= 12)) return fail(SAVE_FAILED);
  const { from, to } = monthRange(year, month);
  const supabase = await createClient();
  const { data, error } = await supabase.from('leave_entries').update({ deleted_at: new Date().toISOString() })
    .eq('code', '조').is('deleted_at', null).gte('work_date', from).lte('work_date', to).select('id');
  if (error) return fail(SAVE_FAILED);
  if (!data.length) return fail('지울 조기퇴근이 없습니다.');
  refresh();
  return { ok: true, message: `조기퇴근 ${data.length}건을 지웠습니다.` };
}

export async function saveGrant(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const year = Number(form.get('year'));
  if (!isYear(year)) return fail(SAVE_FAILED);
  const employee_id = String(form.get('id'));
  const supabase = await createClient();
  const employee = (await readEmployees(supabase, `${year}-01-01`, `${year}-12-31`)).find((e) => e.id === employee_id);
  if (!employee) return fail(SAVE_FAILED);
  const { values, error: invalid } = readGrant(form, priorAccruals(employee, year).length);
  if (invalid) return fail(invalid);
  if (hasResidentNo(values.note)) return fail(RESIDENT_NO_ERROR);
  const { data, error: updateError } = await supabase.from('leave_grants').update(values).eq('employee_id', employee_id).eq('year', year).is('deleted_at', null).select('id');
  if (updateError) return fail(SAVE_FAILED);
  if (!data.length) {
    const { error } = await supabase.from('leave_grants').insert({ ...values, employee_id, year });
    if (error) return fail(SAVE_FAILED);
  }
  refresh();
  redirect(`${PATH}/balance?y=${year}&id=${employee_id}`);
}

/** 아직 정하지 않은 직원을 모두 계산값으로 확정한다. */
export async function confirmSuggested(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const year = Number(form.get('id'));
  if (!isYear(year)) return fail(SAVE_FAILED);
  const supabase = await createClient();
  const [employees, grants] = await Promise.all([readEmployees(supabase, `${year}-01-01`, `${year}-12-31`), readGrants(supabase, year)]);
  const rows = employees.filter((e) => !isExempt(e) && !grants.has(e.id)).map((e) => ({ employee_id: e.id, year, ...suggestGrant(e, year) }));
  if (!rows.length) return fail('모두 확정되어 있습니다.');
  const { error } = await supabase.from('leave_grants').insert(rows);
  if (error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `${rows.length}명을 확정했습니다.` };
}

/** id는 '직원id|yes'(대상에서 뺌) 또는 '직원id|no'(대상에 넣음). */
export async function setExempt(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const [id, exempt] = String(form.get('id')).split('|');
  const supabase = await createClient();
  const { data, error } = await supabase.from('employees').update({ leave_exempt: exempt === 'yes' }).eq('id', id).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '' };
}

export async function saveRule(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const year = Number(form.get('year'));
  const early_leave_days = Number(form.get('early_leave_days'));
  if (!isYear(year) || ![0, 0.25].includes(early_leave_days)) return fail(SAVE_FAILED);
  const supabase = await createClient();
  const { data, error: updateError } = await supabase.from('leave_rules').update({ early_leave_days }).eq('year', year).is('deleted_at', null).select('id');
  if (updateError) return fail(SAVE_FAILED);
  if (!data.length) {
    const { error } = await supabase.from('leave_rules').insert({ year, early_leave_days });
    if (error) return fail(SAVE_FAILED);
  }
  refresh();
  return { ok: true, message: `${year}년 남은 연차를 다시 계산했습니다.` };
}

export async function addHoliday(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const day = String(form.get('day') ?? '');
  const name = String(form.get('name') ?? '').trim();
  if (!isDate(day) || !isYear(Number(day.slice(0, 4)))) return fail(`${FIRST_YEAR}년 이후 날짜를 입력해 주세요.`);
  if (!name || name.length > 50) return fail('이름을 50자 안으로 입력해 주세요.');
  const supabase = await createClient();
  const { error } = await supabase.from('holidays').insert({ day, name });
  if (error) return fail(error.message.includes('holidays_day_key') ? '이미 등록된 날입니다.' : SAVE_FAILED);
  const stale = (await readEntries(supabase, day, day)).filter((e) => e.code !== '휴');
  refresh();
  return {
    ok: true,
    message: `${day} ${name}을(를) 추가했습니다.${stale.length ? `\n이 날 적힌 기록 ${stale.length}건은 이제 세지 않습니다. 조기퇴근을 옮기려면 월별 기록에서 '이 달 배정 지우기' 뒤 다시 배정하세요.` : ''}`,
  };
}

export async function removeHoliday(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('holidays').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '' };
}
