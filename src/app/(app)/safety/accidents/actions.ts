'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { ABSENCES, accidentPath, checkAccident, CLAIMS, type AccidentInput } from '@/lib/accidents';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { createClient } from '@/lib/supabase/server';

const PATH = '/safety/accidents';
const TEXTS = { place: ['장소', 100], injury: ['다친 곳과 정도', 200], description: ['사고 내용', 2000], cause: ['원인', 2000], prevention: ['재발방지 대책', 2000], evidence: ['서류 보관 위치', 200], note: ['메모', 1000] } as const;
type TextKey = keyof typeof TEXTS;

/** 관리자이면서 산업재해를 지정받은 사람만. DB(RLS)에서도 막는다. */
async function allowedClient() {
  if ((await requireUser()).role !== 'admin') return null;
  const supabase = await createClient();
  const { data } = await supabase.rpc('has_grant', { wanted: 'accident' });
  return data ? supabase : null;
}
const refresh = () => { for (const path of [PATH, '/training', '/training/plan', '/training/sessions', '/training/settings', '/tasks', '/']) revalidatePath(path); };

export async function saveAccident(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await allowedClient();
  if (!supabase) return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const texts = {} as Record<TextKey, string>;
  for (const key of Object.keys(TEXTS) as TextKey[]) {
    const [label, max] = TEXTS[key];
    texts[key] = text(key);
    if (texts[key].length > max) return fail(`${label}은(는) ${max}자까지 쓸 수 있습니다.`);
    if (hasResidentNo(texts[key])) return fail(`${label}: ${RESIDENT_NO_ERROR}`);
  }
  const employee_id = text('employee_id') || null;
  let victim = text('victim');
  if (employee_id) {
    const { data } = await supabase.from('employees').select('name').eq('id', employee_id).maybeSingle();
    if (!data) return fail('직원 명단이 바뀌었습니다. 화면을 새로 고쳐 주세요.');
    victim = data.name;
  }
  if (victim.length > 50) return fail('이름은 50자까지 쓸 수 있습니다.');
  if (hasResidentNo(victim)) return fail(RESIDENT_NO_ERROR);
  const absence = ABSENCES.find((x) => x === text('absence'));
  const claim = CLAIMS.find((x) => x === text('claim'));
  if (!absence || !claim) return fail(SAVE_FAILED);
  const time = text('occurred_time');
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return fail('시각을 확인해 주세요.');
  const values: AccidentInput = {
    employee_id, victim, occurred_on: text('occurred_on'), occurred_time: time || null, ...texts, absence, claim,
    rest_days: text('rest_days') ? Number(text('rest_days')) : null, applied_on: text('applied_on') || null, decided_on: text('decided_on') || null, reported_on: text('reported_on') || null,
  };
  const error = checkAccident(values, todayInSeoul());
  if (error) return fail(error);
  const id = text('id');
  const { data, error: failed } = id
    ? await supabase.from('accidents').update(values).eq('id', id).is('deleted_at', null).select('id')
    : await supabase.from('accidents').insert(values).select('id');
  if (failed || !data.length) return fail(SAVE_FAILED);
  refresh();
  redirect(accidentPath(data[0].id));
}

export async function deleteAccident(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await allowedClient();
  if (!supabase) return fail(NO_PERMISSION);
  const { data, error } = await supabase.from('accidents').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  redirect(PATH);
}
