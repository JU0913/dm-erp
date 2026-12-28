import 'server-only';
import type { DocInput } from '@/lib/doc-engine/types';
import { FIRST_YEAR } from '@/lib/leave';
import { readEarlyLeaveDays, readEmployees, readEntries, readGrants, readHolidays } from '@/lib/leave-data';
import { noticeInput, parseNoticeKey, refineNotices } from '@/lib/notices';
import { buildBoard, leaveNotices, monthlyConfirms, type Notice, type Task } from '@/lib/tasks';
import type { createClient } from '@/lib/supabase/server';
import { trainingRoutines } from '@/lib/training';
import { readAccidents, readAccidentYears } from '@/lib/accident-data';
import { accidentRoutines, cutRoutines } from '@/lib/accidents';
import { readTraining, readYearChecks } from '@/lib/training-data';
import { mskRoutines } from '@/lib/msk-tasks';
import { technicianRoutines } from '@/lib/technicians';
import { checkupRoutines } from '@/lib/checkup';
import { postingRoutines } from '@/lib/postings';
import { workItems, type WorkRecord } from '@/lib/work';
import { canSeeWork, readWork } from '@/lib/work-data';

type Client = Awaited<ReturnType<typeof createClient>>;

async function readTasks(supabase: Client): Promise<Task[]> {
  const { data, error } = await supabase.from('tasks').select('id, source_key, employee_id, title, start_on, due_on, status, done_on, note, link, reply, risk, kind, at_time').is('deleted_at', null)
    .order('due_on', { ascending: false }).limit(1000);
  if (error) throw new Error('할 일을 읽지 못했습니다.');
  return data as Task[];
}

async function computeNotices(supabase: Client, today: string, tasks: Task[]): Promise<Notice[]> {
  const year = Number(today.slice(0, 4));
  const leaveYear = Math.max(FIRST_YEAR, year);
  const [employees, holidayRows, grants, entries, earlyLeave] = await Promise.all([
    readEmployees(supabase, today, `${year + 1}-12-31`), readHolidays(supabase, `${year}-01-01`, `${year + 2}-01-31`),
    readGrants(supabase, leaveYear), readEntries(supabase, `${leaveYear}-01-01`, `${leaveYear}-12-31`), readEarlyLeaveDays(supabase, leaveYear),
  ]);
  const holidays = new Set(holidayRows.map((h) => h.day));
  const byId = new Map(employees.map((employee) => [employee.id, { employee, grant: grants.get(employee.id), entries: entries.filter((x) => x.employee_id === employee.id), holidays, earlyLeave }]));
  return refineNotices(employees.flatMap((e) => leaveNotices(e, today, holidays)), tasks, (id) => byId.get(id), today);
}

export const readNotices = async (supabase: Client, today: string) => computeNotices(supabase, today, await readTasks(supabase));

export async function readBoard(supabase: Client, today: string, work?: WorkRecord[]) {
  const [tasks, records] = await Promise.all([readTasks(supabase), work ?? readWork(supabase)]);
  const [notices, routines] = await Promise.all([computeNotices(supabase, today, tasks), readRoutines(supabase, today, records)]);
  return buildBoard(tasks, notices, today, routines, workItems(records));
}

/** 정비업에 필요한 자격인력 수. 정비업 인허가 화면에서 바꾼다. */
export async function readRepairStaff(supabase: Client): Promise<number> {
  const { data } = await supabase.from('app_settings').select('value').eq('key', 'repair_staff').maybeSingle();
  return data?.value ?? 0;
}

export async function readRoutines(supabase: Client, today: string, work?: WorkRecord[]) {
  const year = Number(today.slice(0, 4));
  const [rows, training, accidents, accidentYears, checks, records, required, health] = await Promise.all([readHolidays(supabase, `${year - 1}-01-01`, `${year + 1}-12-31`), readTraining(supabase), readAccidents(supabase),
    readAccidentYears(supabase), readYearChecks(supabase), work ?? readWork(supabase), readRepairStaff(supabase), canSeeWork(supabase, 'health-checks')]);
  const holidays = new Set(rows.map((h) => h.day));
  return [...monthlyConfirms(today, holidays), ...trainingRoutines({ ...training, today, holidays }), ...accidentRoutines(accidents, holidays), ...mskRoutines(records, holidays), ...technicianRoutines({ records, staff: training.people, required, today, holidays }),
    // 건강진단 기록을 볼 수 없는 사람에게는 있는지 없는지 알 수 없어 알리지 않는다.
    ...(health ? checkupRoutines(records, today, holidays) : []), ...postingRoutines(records, today, holidays), ...cutRoutines({ today, accidentYears, clean: checks.filter((c) => c.no_accident).map((c) => c.year), holidays })];
}

/** 할 일의 key로 통지서에 채울 값을 만든다. 직원을 찾지 못하면 undefined. */
export async function readNoticeInput(supabase: Client, sourceKey: string, today: string): Promise<DocInput | undefined> {
  const key = parseNoticeKey(sourceKey);
  if (!key || key.reply) return undefined;
  const year = Math.max(FIRST_YEAR, Number(today.slice(0, 4)));
  const prefix = sourceKey.slice(0, sourceKey.indexOf(`-${key.step}:`));
  const [{ data: employee }, grants, entries, holidays, earlyLeave, closed] = await Promise.all([
    supabase.from('employees').select('id, name, department, position, hired_on, left_on, leave_exempt').eq('id', key.employeeId).is('deleted_at', null).maybeSingle(),
    readGrants(supabase, year), readEntries(supabase, `${year}-01-01`, `${year}-12-31`, key.employeeId), readHolidays(supabase, `${year}-01-01`, `${year}-12-31`),
    readEarlyLeaveDays(supabase, year),
    supabase.from('tasks').select('source_key, done_on').eq('employee_id', key.employeeId).eq('status', 'done').is('deleted_at', null),
  ]);
  if (!employee) return undefined;
  const receivedAt = (step: number) => closed.data?.find((t) => t.source_key === `${prefix}-${step}:${key.employeeId}`)?.done_on ?? undefined;
  return noticeInput(key, {
    employee, team: [employee.department, employee.position].filter(Boolean).join(' '), grant: grants.get(employee.id), entries,
    holidays: new Set(holidays.map((h) => h.day)), earlyLeave, received: { 1: receivedAt(1), 3: receivedAt(3) }, today,
  });
}

/** 할 일에서 만든 문서 중 지금 쓰는 것. */
export async function readSourceDocument(supabase: Client, sourceKey: string) {
  const { data } = await supabase.from('documents').select('id, title, status, doc_no').eq('source_key', sourceKey).in('status', ['draft', 'issued'])
    .is('deleted_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
  return data;
}
