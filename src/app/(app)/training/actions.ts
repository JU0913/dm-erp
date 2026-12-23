'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { readAccidentYears } from '@/lib/accident-data';
import { createClient } from '@/lib/supabase/server';
import { checkPlan, checkSession, HANDOUT, isSlot, planOf, TRAINING_START, type Plan, METHODS, WORK_KINDS, type SessionInput } from '@/lib/training';
import { readCourses, readPeople, readPlans, readSession } from '@/lib/training-data';

const PATH = '/training/sessions';
const PLAN_PATH = '/training/plan';
const TEXTS = { place: 100, instructor: 100, content: 2000, materials: 500, note: 500 } as const;
const TEXT_LABEL: Record<keyof typeof TEXTS, string> = { place: '장소', instructor: '강사', content: '교육 내용', materials: '사용 자료', note: '메모' };
const isAdmin = async () => (await requireUser()).role === 'admin';
const refresh = () => { for (const path of ['/training', PLAN_PATH, PATH, '/training/settings', '/tasks', '/']) revalidatePath(path); };
const isTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export async function saveSession(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const supabase = await createClient();
  const [courses, people] = await Promise.all([readCourses(supabase), readPeople(supabase)]);
  const course = courses.find((c) => c.id === text('course_id'));
  const method = METHODS.find((m) => m === text('method'));
  const status = text('status');
  const held_on = text('held_on');
  if (!course) return fail('교육을 골라 주세요.');
  if (!method) return fail('교육 방법을 골라 주세요.');
  if (status !== 'planned' && status !== 'done') return fail('진행 상태를 골라 주세요.');
  if (!isDate(held_on) || held_on < '2020-01-01') return fail('교육한 날을 확인해 주세요.');
  const texts = {} as Record<keyof typeof TEXTS, string>;
  for (const key of Object.keys(TEXTS) as (keyof typeof TEXTS)[]) {
    texts[key] = text(key);
    if (texts[key].length > TEXTS[key]) return fail(`${TEXT_LABEL[key]}은(는) ${TEXTS[key]}자까지 쓸 수 있습니다.`);
    if (hasResidentNo(texts[key])) return fail(`${TEXT_LABEL[key]}: ${RESIDENT_NO_ERROR}`);
  }
  let raw: unknown;
  try { raw = JSON.parse(text('attendees')); } catch { return fail(SAVE_FAILED); }
  if (!Array.isArray(raw)) return fail(SAVE_FAILED);
  const handout = method === HANDOUT;
  const minutesById = new Map(raw.map((a: { id?: unknown; minutes?: unknown }) => [String(a?.id), Number(a?.minutes)]));
  const attendees = people.filter((p) => minutesById.has(p.id)).map((p) => ({ id: p.id, name: p.name, minutes: handout ? 0 : minutesById.get(p.id)! }));
  if (attendees.length !== minutesById.size) return fail('직원 명단이 바뀌었습니다. 화면을 새로 고쳐 주세요.');
  // 명단에서 삭제한 직원은 화면에 나오지 않으므로, 예전에 참석한 기록을 그대로 둔다.
  const id = text('id');
  const before = id ? await readSession(supabase, id) : null;
  if (id && !before) return fail(SAVE_FAILED);
  const kept = (before?.attendees ?? []).filter((a) => !people.some((p) => p.id === a.id)).map((a) => ({ ...a, minutes: handout ? 0 : a.minutes }));
  const late = attendees.find((a) => people.find((p) => p.id === a.id)!.hired_on > held_on);
  if (late && course.cycle !== 'hire') return fail(`${late.name} 님은 이 날짜에 아직 입사하지 않았습니다.`);
  const [starts_at, ends_at] = handout ? [null, null] : [text('starts_at'), text('ends_at')].map((t) => (isTime(t) ? t : null));
  const values: SessionInput = { course_id: course.id, status, held_on, starts_at, ends_at, minutes: handout ? 0 : Number(text('minutes')), method, ...texts, attendees: [...attendees, ...kept] };
  const error = checkSession(values, course, todayInSeoul());
  if (error) return fail(error);

  const { data, error: failed } = id
    ? await supabase.from('training_sessions').update(values).eq('id', id).is('deleted_at', null).select('id')
    : await supabase.from('training_sessions').insert(values).select('id');
  if (failed || !data.length) return fail(SAVE_FAILED);
  refresh();
  redirect(`${PATH}?id=${data[0].id}`);
}

/** 연간 일정의 날짜·시간·장소 등을 정한다. rest를 고르면 그 해의 남은 달에도 시간과 장소, 강사를 함께 넣는다. */
export async function savePlan(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const supabase = await createClient();
  const [courses, plans] = await Promise.all([readCourses(supabase), readPlans(supabase)]);
  const course = courses.find((c) => c.id === text('course_id'));
  const slot = text('slot');
  if (!course || !isSlot(slot) || slot < TRAINING_START.slice(0, 4)) return fail(SAVE_FAILED);
  const method = METHODS.find((m) => m === text('method')) ?? null;
  const handout = method === HANDOUT;
  const held_on = text('held_on') || null;
  if (held_on && !isDate(held_on)) return fail('교육할 날을 확인해 주세요.');
  const minutes: Record<string, number | null> = {};
  for (const key of ['field_minutes', 'office_minutes']) {
    const n = Number(text(key));
    minutes[key] = handout || !text(key) ? null : n;
    if (minutes[key] !== null && (!Number.isInteger(n) || n < 1 || n > 600)) return fail('교육 시간은 1분부터 600분(10시간)까지 적을 수 있습니다. 더 길면 여러 날로 나눠 주세요.');
  }
  for (const key of ['place', 'instructor', 'content', 'materials'] as const) {
    if (text(key).length > TEXTS[key]) return fail(`${TEXT_LABEL[key]}은(는) ${TEXTS[key]}자까지 쓸 수 있습니다.`);
    if (hasResidentNo(text(key))) return fail(`${TEXT_LABEL[key]}: ${RESIDENT_NO_ERROR}`);
  }
  for (const key of ['starts_at', 'ends_at']) if (text(key) && !isTime(text(key))) return fail('시각을 확인해 주세요.');
  const common = {
    starts_at: handout ? null : text('starts_at') || null, ends_at: handout ? null : text('ends_at') || null, field_minutes: minutes.field_minutes, office_minutes: minutes.office_minutes,
    method, place: text('place'), instructor: text('instructor'),
  };
  const plan: Plan = { course_id: course.id, slot, held_on, ...common, content: text('content'), materials: text('materials'), skipped: course.monthly && form.get('skipped') === 'on' };
  const error = checkPlan(plan, course);
  if (error) return fail(error);
  const rows = [plan];
  if (course.monthly && !plan.skipped && form.get('rest') === 'on') {
    for (let m = Number(slot.slice(5)) + 1; m <= 12; m += 1) {
      const next = `${slot.slice(0, 4)}-${String(m).padStart(2, '0')}`;
      const old = planOf(plans, course.id, next);
      rows.push({ course_id: course.id, slot: next, held_on: old?.held_on ?? null, ...common, content: old?.content ?? '', materials: old?.materials ?? '', skipped: old?.skipped ?? false });
    }
  }
  const { error: failed } = await supabase.rpc('save_training_plans', { rows });
  if (failed) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: rows.length > 1 ? `${Number(slot.slice(5))}월부터 12월까지 저장했습니다.` : '저장했습니다.' };
}

export async function deleteSession(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('training_sessions').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  redirect(PATH);
}

/** 직원별 교육 대상 구분을 한 번에 저장한다. 바뀐 사람만 고친다. */
export async function saveTargets(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const people = await readPeople(supabase);
  const changes: { id: string; isNew: boolean; values: Record<string, unknown> }[] = [];
  for (const p of people) {
    if (!form.has(`kind:${p.id}`)) continue;
    const kind = String(form.get(`kind:${p.id}`));
    const supervisor_on = String(form.get(`supervisor:${p.id}`) ?? '') || null;
    const env_on = String(form.get(`env:${p.id}`) ?? '') || null;
    const flag = (name: string) => form.get(`${name}:${p.id}`) === 'on';
    const values = { work_kind: kind, supervisor_on, env_on, privacy: flag('privacy'), pension: flag('pension'), exempt: flag('exempt') };
    if (!kind) {
      if (p.target || supervisor_on || env_on) return fail(`${p.name} 님의 근무 구분을 골라 주세요.`);
      continue;
    }
    if (!WORK_KINDS.some((k) => k === kind)) return fail(SAVE_FAILED);
    if (supervisor_on && (!isDate(supervisor_on) || supervisor_on > todayInSeoul())) return fail(`${p.name} 님의 관리감독자 지정일을 확인해 주세요. 오늘보다 뒤일 수 없습니다.`);
    if (env_on && (!isDate(env_on) || env_on > todayInSeoul())) return fail(`${p.name} 님의 환경기술인 임명일을 확인해 주세요. 오늘보다 뒤일 수 없습니다.`);
    const same = p.target && (Object.keys(values) as (keyof typeof values)[]).every((k) => p.target![k] === values[k]);
    if (!same) changes.push({ id: p.id, isNew: !p.target, values });
  }
  const [added, edited] = [changes.filter((c) => c.isNew), changes.filter((c) => !c.isNew)];
  const results = await Promise.all([
    ...(added.length ? [supabase.from('training_targets').insert(added.map((c) => ({ id: c.id, ...c.values }))).select('id')] : []),
    ...edited.map((c) => supabase.from('training_targets').update(c.values).eq('id', c.id).select('id')),
  ]);
  if (results.some((r) => r.error || !r.data.length)) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: changes.length ? `${changes.length}명의 구분을 저장했습니다.` : '바뀐 내용이 없습니다.' };
}

/** 전년도에 산재가 없었던 해를 고른다. 그해의 정기 안전보건교육 시간이 절반이 된다. */
export async function saveCleanYear(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const year = Number(form.get('year'));
  if (!Number.isInteger(year) || year < 2026 || year > 2100) return fail(SAVE_FAILED);
  const no_accident = form.get('no_accident') === 'on';
  const checked_on = String(form.get('checked_on') ?? '') || null;
  const evidence = String(form.get('evidence') ?? '').trim();
  if (evidence.length > 200) return fail('증빙 보관 위치는 200자까지 쓸 수 있습니다.');
  if (hasResidentNo(evidence)) return fail(RESIDENT_NO_ERROR);
  if (checked_on && (!isDate(checked_on) || checked_on > todayInSeoul())) return fail('조회한 날을 확인해 주세요. 오늘보다 뒤일 수 없습니다.');
  if (no_accident && (!checked_on || !evidence)) return fail('산재 현황을 조회한 날과 증빙 보관 위치를 적은 뒤에 켤 수 있습니다.');
  if (no_accident && checked_on! < `${year}-01-01`) return fail(`${year - 1}년이 끝나기 전의 조회 결과로는 확인할 수 없습니다. ${year}년 1월 1일 이후에 조회해 주세요.`);
  const supabase = await createClient();
  if (no_accident && (await readAccidentYears(supabase)).get(year - 1)) return fail(`산업재해에 ${year - 1}년 기록이 있어 켤 수 없습니다.`);
  const { data, error } = await supabase.from('training_years').update({ no_accident, checked_on, evidence }).eq('year', year).select('id');
  if (error) return fail(SAVE_FAILED);
  if (!data.length && (await supabase.from('training_years').insert({ year, no_accident, checked_on, evidence })).error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: no_accident ? `${year}년 정기 안전보건교육 시간을 절반으로 줄였습니다.` : `${year}년은 원래 시간대로 셉니다.` };
}

export async function saveCourse(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const course = (await readCourses(supabase)).find((c) => c.id === String(form.get('id')));
  if (!course) return fail(SAVE_FAILED);
  const month = Number(form.get('plan_month'));
  if (course.cycle === 'year' && !(Number.isInteger(month) && month >= 1 && month <= 12)) return fail('교육할 달을 골라 주세요.');
  const { data, error } = await supabase.from('training_courses')
    .update({ is_active: form.get('is_active') === 'on', ...(course.cycle === 'year' && { plan_month: month }) }).eq('id', course.id).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '저장했습니다.' };
}
