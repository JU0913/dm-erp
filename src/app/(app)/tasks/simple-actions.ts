'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { isTurn, REPEAT_KEY, type Repeat } from '@/lib/repeats';
import { createClient } from '@/lib/supabase/server';

const isAdmin = async () => (await requireUser()).role === 'admin';
const refresh = () => revalidatePath('/', 'layout');
const isId = (v: string) => /^[0-9a-f-]{36}$/.test(v);

/** 날짜와 내용만 적어 넣는다. 반복을 고르면 그 날짜부터 되풀이된다. */
export async function addSimple(form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const [title, day, every] = ['title', 'day', 'every'].map((k) => String(form.get(k) ?? '').trim());
  if (!title || title.length > 200) return fail('할 일을 200자 안으로 적어 주세요.');
  if (!isDate(day)) return fail('날짜를 골라 주세요.');
  if (hasResidentNo(title)) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const { error } = every === 'week' || every === 'month'
    ? await supabase.from('task_repeats').insert({ title, every, start_on: day })
    : await supabase.from('tasks').insert({ title, start_on: day, due_on: day, risk: '보통', simple: true });
  if (error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '넣었습니다.' };
}

/** 체크하면 오늘 끝낸 것으로 남고, 다시 누르면 되돌린다. ref는 할 일의 id이거나 되풀이되는 일의 회차. */
export async function checkSimple(ref: string, done: boolean): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const today = todayInSeoul();
  const turn = ref.match(REPEAT_KEY);
  if (turn && done) {
    const { data } = await supabase.from('task_repeats').select('id, title, every, start_on, ended_on').eq('id', turn[1]).is('deleted_at', null).maybeSingle();
    if (!data || !isDate(turn[2]) || !isTurn(data as Repeat, turn[2])) return fail('바뀐 할 일입니다. 화면을 새로 고쳐 주세요.');
    const { error } = await supabase.from('tasks').insert({ source_key: ref, title: data.title, start_on: turn[2], due_on: turn[2], status: 'done', done_on: today, risk: '보통', simple: true });
    if (error) return fail(error.message.includes('tasks_source_key') ? '이미 체크한 일입니다. 화면을 새로 고쳐 주세요.' : SAVE_FAILED);
  } else {
    if (!isId(ref)) return fail(SAVE_FAILED);
    const { data: task } = await supabase.from('tasks').select('source_key, status').eq('id', ref).eq('simple', true).is('deleted_at', null).maybeSingle();
    if (!task) return fail('바뀐 할 일입니다. 화면을 새로 고쳐 주세요.');
    if ((task.status === 'open') === done) {
      // 되풀이되는 일은 체크한 기록을 지우면 그 회차가 다시 나온다.
      const { error } = await supabase.from('tasks').update(done ? { status: 'done', done_on: today } : task.source_key ? { deleted_at: new Date().toISOString() } : { status: 'open', done_on: null }).eq('id', ref);
      if (error) return fail(SAVE_FAILED);
    }
  }
  refresh();
  return { ok: true, message: '' };
}

export async function deleteSimple(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const { data, error } = await (await createClient()).from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).eq('simple', true).is('source_key', null).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '삭제했습니다.' };
}

/** 오늘 이후로는 나오지 않게 한다. 끝낸 기록은 남는다. */
export async function stopRepeat(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const id = String(form.get('id'));
  const { data: row } = await supabase.from('task_repeats').select('start_on').eq('id', id).is('deleted_at', null).is('ended_on', null).maybeSingle();
  if (!row) return fail(SAVE_FAILED);
  const { error } = await supabase.from('task_repeats').update({ ended_on: row.start_on }).eq('id', id);
  if (error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '그만하기로 했습니다.' };
}
