'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { createClient } from '@/lib/supabase/server';
import { readNotices } from '@/lib/task-data';
import { isTaskLink } from '@/lib/task-links';

const PATH = '/tasks';
const isAdmin = async () => (await requireUser()).role === 'admin';
const refresh = () => { revalidatePath(PATH); revalidatePath('/'); };

export async function addTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const [title, due_on, note, link] = [text('title'), text('due_on'), text('note'), text('link')];
  if (!title || title.length > 200) return fail('할 일을 200자 안으로 적어 주세요.');
  if (!isDate(due_on)) return fail('기한을 입력해 주세요.');
  if (note.length > 500) return fail('메모는 500자까지 쓸 수 있습니다.');
  if (link && !isTaskLink(link)) return fail('연결할 화면을 다시 골라 주세요.');
  if (hasResidentNo(title) || hasResidentNo(note)) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const { error } = await supabase.from('tasks').insert({ title, due_on, note, link: link || null });
  if (error) return fail(SAVE_FAILED);
  refresh();
  redirect(PATH);
}

/** 처리 결과를 남긴다. ref는 저장된 일의 id 또는 계산한 기한의 key. */
export async function closeTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const ref = String(form.get('ref'));
  const status = String(form.get('status'));
  const done_on = String(form.get('done_on') ?? '');
  const note = String(form.get('note') ?? '').trim();
  const today = todayInSeoul();
  if (!['done', 'skipped'].includes(status)) return fail('어떻게 처리했는지 골라 주세요.');
  if (!isDate(done_on) || done_on > today) return fail('처리한 날을 확인해 주세요. 오늘보다 뒤일 수 없습니다.');
  if (status === 'skipped' && !note) return fail('필요 없는 이유를 메모에 적어 주세요. 예: 사용 계획서를 모두 받음');
  if (note.length > 500) return fail('메모는 500자까지 쓸 수 있습니다.');
  if (hasResidentNo(note)) return fail(RESIDENT_NO_ERROR);

  const supabase = await createClient();
  if (ref.startsWith('leave:')) {
    const notice = (await readNotices(supabase, today)).find((n) => n.key === ref);
    if (!notice) return fail(SAVE_FAILED);
    if (status === 'done' && notice.start && done_on < notice.start) return fail(`법정 기간이 ${notice.start}부터라 그 전에 준 것은 인정되지 않을 수 있습니다. 날짜를 확인해 주세요.`);
    const { error } = await supabase.from('tasks').insert({
      source_key: ref, employee_id: notice.employee_id, title: notice.title, start_on: notice.start, due_on: notice.due, status, done_on, note,
    });
    if (error) return fail(error.message.includes('tasks_source_key') ? '이미 처리한 일입니다. 화면을 새로 고쳐 주세요.' : SAVE_FAILED);
  } else {
    const { data, error } = await supabase.from('tasks').update({ status, done_on, note }).eq('id', ref).eq('status', 'open').is('deleted_at', null).select('id');
    if (error || !data.length) return fail(SAVE_FAILED);
  }
  refresh();
  redirect(PATH);
}

/** 잘못 처리한 것을 되돌린다. 계산한 기한은 처리 기록을 취소하면 다시 나온다. */
export async function reopenTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const id = String(form.get('id'));
  const supabase = await createClient();
  const { data: task } = await supabase.from('tasks').select('source_key').eq('id', id).is('deleted_at', null).maybeSingle();
  if (!task) return fail(SAVE_FAILED);
  const { error } = await supabase.from('tasks').update(task.source_key ? { deleted_at: new Date().toISOString() } : { status: 'open', done_on: null }).eq('id', id);
  if (error) return fail(SAVE_FAILED);
  refresh();
  redirect(PATH);
}

export async function deleteTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('tasks').update({ deleted_at: new Date().toISOString() })
    .eq('id', String(form.get('id'))).is('source_key', null).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  redirect(PATH);
}
