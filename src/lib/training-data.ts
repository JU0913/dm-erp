import 'server-only';
import type { DocInput } from '@/lib/doc-engine/types';
import type { createClient } from '@/lib/supabase/server';
import { logInput, planInput, yearPlan, type Course, type Person, type Session } from '@/lib/training';

type Client = Awaited<ReturnType<typeof createClient>>;
const PAGE = 1000;
const SESSION = 'id, course_id, status, held_on, starts_at, ends_at, minutes, method, place, instructor, content, materials, note, attendees';

export async function readCourses(supabase: Client): Promise<Course[]> {
  const { data, error } = await supabase.from('training_courses')
    .select('id, code, name, section, cycle, audience, field_minutes, office_minutes, allow_handout, monthly, plan_month, risk, law, guide, is_active').is('deleted_at', null).order('sort');
  if (error) throw new Error('교육 종류를 읽지 못했습니다.');
  return data as Course[];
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
/** 채용 시 교육은 오래된 기록도 봐야 하므로 전부 읽는다. */
export async function readTraining(supabase: Client) {
  const [courses, people, sessions] = await Promise.all([readCourses(supabase), readPeople(supabase), readSessions(supabase, '2020-01-01')]);
  return { courses, people, sessions };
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
