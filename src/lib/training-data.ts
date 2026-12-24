import 'server-only';
import type { DocInput } from '@/lib/doc-engine/types';
import type { createClient } from '@/lib/supabase/server';
import type { TrainingFile } from '@/lib/training-files';
import { logInput, planInput, yearPlan, type Course, type Person, type Plan, type Session } from '@/lib/training';

type Client = Awaited<ReturnType<typeof createClient>>;
const PAGE = 1000;
const SESSION = 'id, course_id, status, held_on, starts_at, ends_at, minutes, method, place, instructor, content, materials, note, attendees';

export type YearCheck = { year: number; no_accident: boolean; checked_on: string | null; evidence: string };
export async function readYearChecks(supabase: Client): Promise<YearCheck[]> {
  const { data, error } = await supabase.from('training_years').select('year, no_accident, checked_on, evidence');
  if (error) throw new Error('교육 감면 설정을 읽지 못했습니다.');
  return data;
}
export async function readCourses(supabase: Client): Promise<Course[]> {
  const [{ data, error }, checks] = await Promise.all([supabase.from('training_courses')
    .select('id, code, name, section, cycle, audience, field_minutes, office_minutes, allow_handout, monthly, plan_month, risk, law, guide, is_active, online_percent').is('deleted_at', null).order('sort'), readYearChecks(supabase)]);
  if (error) throw new Error('교육 종류를 읽지 못했습니다.');
  const clean = checks.filter((y) => y.no_accident).map((y) => y.year);
  // 무재해 감면은 정기 안전보건교육(근로자·관리감독자)에만 있다.
  return (data as Course[]).map((c) => (c.section === '정기교육' ? { ...c, halved: clean } : c));
}
export async function readPeople(supabase: Client): Promise<Person[]> {
  const [people, targets] = await Promise.all([
    supabase.from('employees').select('id, name, department, position, hired_on, left_on').is('deleted_at', null).order('hired_on').order('name').limit(PAGE),
    supabase.from('training_targets').select('id, work_kind, supervisor_on, env_on, privacy, pension, exempt').limit(PAGE),
  ]);
  if (people.error || targets.error) throw new Error('교육 대상을 읽지 못했습니다.');
  const byId = new Map(targets.data.map(({ id, ...target }) => [id, target]));
  return people.data.map((p) => ({ ...p, target: byId.get(p.id) ?? null }));
}
export async function readSessions(supabase: Client, from: string, to = '9999-12-31'): Promise<Session[]> {
  const rows: Session[] = [];
  for (;;) {
    const { data, error } = await supabase.from('training_sessions').select(SESSION).is('deleted_at', null).gte('held_on', from).lte('held_on', to)
      .order('held_on', { ascending: false }).order('id').range(rows.length, rows.length + PAGE - 1);
    if (error) throw new Error('교육 기록을 읽지 못했습니다.');
    rows.push(...(data as Session[]));
    if (data.length < PAGE) return rows;
  }
}
export async function readSession(supabase: Client, id: string): Promise<Session | null> {
  const { data, error } = await supabase.from('training_sessions').select(SESSION).eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error('교육 기록을 읽지 못했습니다.');
  return data as Session | null;
}
export async function readPlans(supabase: Client): Promise<Plan[]> {
  const { data, error } = await supabase.from('training_plans')
    .select('course_id, slot, held_on, starts_at, ends_at, field_minutes, office_minutes, method, place, instructor, content, materials, skipped').order('slot', { ascending: false }).limit(PAGE);
  if (error) throw new Error('교육 일정을 읽지 못했습니다.');
  return data as Plan[];
}
/** 채용 시 교육은 오래된 기록도 봐야 하므로 전부 읽는다. */
export async function readTraining(supabase: Client) {
  const [courses, people, sessions, plans] = await Promise.all([readCourses(supabase), readPeople(supabase), readSessions(supabase, '2020-01-01'), readPlans(supabase)]);
  return { courses, people, sessions, plans };
}
/** 교육 기록으로 교육일지를 채운다. */
export async function readTrainingLog(supabase: Client, id: string): Promise<DocInput | undefined> {
  const [session, courses, people] = await Promise.all([readSession(supabase, id), readCourses(supabase), readPeople(supabase)]);
  const course = courses.find((c) => c.id === session?.course_id);
  return session && course ? logInput(session, course, people) : undefined;
}

export async function readTrainingPlan(supabase: Client, year: number, today: string): Promise<DocInput> {
  return planInput(year, yearPlan({ ...(await readTraining(supabase)), year, today }));
}

/** 교육에 붙은 파일. 목록만 읽고 내용은 열 때 받으므로 파일이 많거나 커도 느려지지 않는다. */
export async function readTrainingFiles(supabase: Client, filter: { course?: string; session?: string } = {}): Promise<TrainingFile[]> {
  let query = supabase.from('training_files').select('id, course_id, session_id, kind, name, created_at, files(mime, size, storage_path)').is('deleted_at', null);
  if (filter.course) query = query.eq('course_id', filter.course);
  if (filter.session) query = query.eq('session_id', filter.session);
  const { data, error } = await query.order('created_at').limit(PAGE);
  if (error) throw new Error('교육 파일을 읽지 못했습니다.');
  return data as unknown as TrainingFile[];
}
