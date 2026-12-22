import 'server-only';
import { monthRange, type Entry, type Grant, type LeaveEmployee } from '@/lib/leave';
import { agreementInput, confirmInput, type LeaveForm, type LeaveFormData } from '@/lib/leave-forms';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
const PAGE = 1000; // API가 한 번에 주는 최대 줄 수. 넘으면 잘리므로 나눠 읽는다.

export async function readEntries(supabase: Client, from: string, to: string, employeeId?: string): Promise<Entry[]> {
  const rows: Entry[] = [];
  for (;;) {
    let query = supabase.from('leave_entries').select('employee_id, work_date, code').is('deleted_at', null).gte('work_date', from).lte('work_date', to);
    if (employeeId) query = query.eq('employee_id', employeeId);
    const { data, error } = await query.order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error('연차 기록을 읽지 못했습니다.');
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

/** 그 기간에 하루라도 재직한 직원. */
export async function readEmployees(supabase: Client, from: string, to: string): Promise<LeaveEmployee[]> {
  const { data, error } = await supabase.from('employees').select('id, name, position, hired_on, left_on, leave_exempt')
    .is('deleted_at', null).lte('hired_on', to).or(`left_on.is.null,left_on.gte.${from}`).order('hired_on').order('name');
  if (error) throw new Error('직원을 읽지 못했습니다.');
  return data;
}

export type Holiday = { id: string; day: string; name: string };
export async function readHolidays(supabase: Client, from: string, to: string): Promise<Holiday[]> {
  const { data, error } = await supabase.from('holidays').select('id, day, name').is('deleted_at', null).gte('day', from).lte('day', to).order('day');
  if (error) throw new Error('공휴일을 읽지 못했습니다.');
  return data;
}

export async function readEarlyLeaveDays(supabase: Client, year: number): Promise<number> {
  const { data, error } = await supabase.from('leave_rules').select('early_leave_days').eq('year', year).is('deleted_at', null).maybeSingle();
  if (error) throw new Error('연차 기준을 읽지 못했습니다.');
  return data?.early_leave_days ?? 0;
}

export async function readGrants(supabase: Client, year: number): Promise<Map<string, Grant>> {
  const { data, error } = await supabase.from('leave_grants').select('employee_id, regular, monthly, carried, adjustment, note, prior_used').eq('year', year).is('deleted_at', null);
  if (error) throw new Error('부여 일수를 읽지 못했습니다.');
  return new Map(data.map(({ employee_id, ...grant }) => [employee_id, grant]));
}

/** 연차 합의서와 월별 확인서에 채울 값. */
export async function readLeaveForm(supabase: Client, form: LeaveForm, today: string) {
  const from = `${form.year}-01-01`;
  const to = form.month ? monthRange(form.year, form.month).to : `${form.year}-12-31`;
  const { data: people, error } = await supabase.from('employees').select('id, name, department, position, hired_on, left_on, leave_exempt')
    .is('deleted_at', null).lte('hired_on', to).or(`left_on.is.null,left_on.gte.${form.month ? monthRange(form.year, form.month).from : from}`).order('hired_on').order('name');
  if (error) throw new Error('직원을 읽지 못했습니다.');
  const [entries, holidays, grants, earlyLeave] = await Promise.all([
    readEntries(supabase, from, to), readHolidays(supabase, from, `${form.year}-12-31`), readGrants(supabase, form.year), readEarlyLeaveDays(supabase, form.year),
  ]);
  const data: LeaveFormData = { people, entries, holidays: new Set(holidays.map((h) => h.day)), grants, earlyLeave, today };
  return form.month ? confirmInput(form.year, form.month, data) : agreementInput(form.year, data);
}
