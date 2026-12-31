'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { quickAdd } from '@/app/(app)/work/actions';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { parseNoticeKey } from '@/lib/notices';
import { leavingHref, leavingKey } from '@/lib/leaving';
import { createClient } from '@/lib/supabase/server';
import { readNotices, readRoutines } from '@/lib/task-data';
import { isTaskLink } from '@/lib/task-links';
import { RISKS } from '@/lib/tasks';

const PATH = '/tasks';
const REPLIES: Record<string, { reply: 'full' | 'partial' | 'none'; label: string }> = {
  reply_full: { reply: 'full', label: '모두 냄' }, reply_partial: { reply: 'partial', label: '일부만 냄' }, reply_none: { reply: 'none', label: '안 냄' },
};
/** 목록을 골랐으면 그 메뉴의 관리대장에 넣고 그 기록으로 간다. */
const putTask = (form: FormData) => quickAdd(null, form);
const isAdmin = async () => (await requireUser()).role === 'admin';
const refresh = () => { revalidatePath(PATH); revalidatePath('/'); revalidatePath('/hr', 'layout'); };

export async function saveTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const kind = text('kind') === 'event' ? 'event' : 'task';
  const event = kind === 'event';
  const risk = event ? '보통' : RISKS.find((r) => r === text('risk'));
  const id = text('id');
  const [title, start_on, due_on, note, link] = [text('title'), text('start_on'), text('due_on') || (event ? text('start_on') : ''), text('note'), text('link')];
  if (!title || title.length > 200) return fail(`${event ? '일정을' : '할 일을'} 200자 안으로 적어 주세요.`);
  if (!isDate(start_on) || !isDate(due_on)) return fail(event ? '날짜를 입력해 주세요.' : '시작일과 마감일을 입력해 주세요.');
  if (due_on < start_on) return fail(event ? '끝나는 날은 시작하는 날보다 빠를 수 없습니다.' : '마감일은 시작일보다 빠를 수 없습니다.');
  const at_time = text('at_time') || null;
  if (at_time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(at_time)) return fail('시각을 확인해 주세요.');
  if (note.length > 500) return fail('메모는 500자까지 쓸 수 있습니다.');
  if (!risk) return fail('위험도를 골라 주세요.');
  if (link && !isTaskLink(link)) return fail('연결할 화면을 다시 골라 주세요.');
  if (hasResidentNo(title) || hasResidentNo(note)) return fail(RESIDENT_NO_ERROR);
  const menu = text('menu');
  if (!id && !event && menu) {
    const result = await putTask(form);
    if (result) return result;
  }
  const supabase = await createClient();
  const values = { title, start_on, due_on, note, link: link || null, risk, ...(event && { at_time }) };
  const { data, error } = id
    ? await supabase.from('tasks').update(values).eq('id', id).eq('kind', kind).eq('status', 'open').is('source_key', null).is('deleted_at', null).select('id')
    : await supabase.from('tasks').insert({ ...values, kind }).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  redirect(id || event ? `${PATH}?id=${data[0].id}` : PATH);
}

/** 처리 결과를 남긴다. ref는 저장된 일의 id 또는 계산한 기한의 key. */
export async function closeTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const ref = String(form.get('ref'));
  const status = String(form.get('status'));
  const done_on = String(form.get('done_on') ?? '');
  const note = String(form.get('note') ?? '').trim();
  const today = todayInSeoul();
  const reply = REPLIES[status];
  if (!reply && !['done', 'skipped'].includes(status)) return fail('어떻게 처리했는지 골라 주세요.');
  if (!isDate(done_on) || done_on > today) return fail('처리한 날을 확인해 주세요. 오늘보다 뒤일 수 없습니다.');
  if (status === 'skipped' && !note) return fail('필요 없는 이유를 메모에 적어 주세요. 예: 다른 날에 이미 처리함');
  if (note.length > 500) return fail('메모는 500자까지 쓸 수 있습니다.');
  if (hasResidentNo(note)) return fail(RESIDENT_NO_ERROR);

  const supabase = await createClient();
  if (ref.startsWith('leave:')) {
    const notice = (await readNotices(supabase, today)).find((n) => n.key === ref);
    if (!notice) return fail(SAVE_FAILED);
    if (Boolean(reply) !== Boolean(parseNoticeKey(ref)?.reply)) return fail('어떻게 처리했는지 골라 주세요.');
    if (reply && done_on < notice.start!) return fail(`촉구서를 받은 날(${notice.start})보다 빠를 수 없습니다.`);
    if (reply?.reply === 'none' && today <= notice.due) return fail(`${notice.due}까지는 계획서를 낼 수 있습니다. 그날이 지난 뒤에 '안 냄'으로 기록해 주세요.`);
    if (status === 'done' && notice.start && done_on < notice.start) return fail(`법정 기간이 ${notice.start}부터라 그 전에 준 것은 인정되지 않을 수 있습니다. 날짜를 확인해 주세요.`);
    const { error } = await supabase.from('tasks').insert({
      source_key: ref, employee_id: notice.employee_id, title: reply ? `${notice.title} (${reply.label})` : notice.title,
      start_on: notice.start, due_on: notice.due, status: reply ? 'done' : status, done_on, note, reply: reply?.reply ?? null, risk: notice.risk,
    });
    if (error) return fail(error.message.includes('tasks_source_key') ? '이미 처리한 일입니다. 화면을 새로 고쳐 주세요.' : SAVE_FAILED);
  } else if (ref.includes(':')) {
    // 저장된 할 일의 번호에는 ':'이 없다. 나머지는 모두 계산한 일이다.
    const routine = (await readRoutines(supabase, today)).find((r) => r.key === ref);
    if (!routine || reply) return fail('이미 처리했거나 바뀐 일입니다. 화면을 새로 고쳐 주세요.');
    if (routine.recorded && status !== 'skipped') return fail('해당 기록 화면에 적으면 저절로 처리됩니다.');
    const { error } = await supabase.from('tasks').insert({ source_key: ref, employee_id: leavingKey(ref)?.employeeId ?? null, title: ref.startsWith('follow:contract-end:') ? '근로계약 끝남: 이어갈지 정하기' : routine.title, start_on: routine.from, due_on: routine.due, status, done_on, note, risk: routine.risk, simple: routine.simple ?? false });
    if (error) return fail(error.message.includes('tasks_source_key') ? '이미 처리한 일입니다. 화면을 새로 고쳐 주세요.' : SAVE_FAILED);
  } else {
    const { data, error } = await supabase.from('tasks').update({ status, done_on, note }).eq('id', ref).eq('kind', 'task').eq('status', 'open').is('deleted_at', null).select('id');
    if (error || !data.length) return fail(SAVE_FAILED);
  }
  refresh();
  // 직원의 퇴사 처리 화면에서 눌렀으면 그 화면에 머문다.
  const leaving = form.get('stay') ? leavingKey(ref) : undefined;
  redirect(leaving ? leavingHref(leaving.employeeId) : PATH);
}

/** 잘못 처리한 것을 되돌린다. 계산한 기한은 처리 기록을 취소하면 다시 나온다. */
export async function reopenTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const id = String(form.get('id'));
  const supabase = await createClient();
  const { data: task } = await supabase.from('tasks').select('source_key').eq('id', id).is('deleted_at', null).maybeSingle();
  if (!task) return fail(SAVE_FAILED);
  // 촉구서를 준 기록을 취소하면 그 뒤의 계획서 확인도 함께 취소한다.
  const { error } = task.source_key
    ? await supabase.from('tasks').update({ deleted_at: new Date().toISOString() }).in('source_key', [task.source_key, task.source_key.replace(/-([13]):/, '-$1r:')]).is('deleted_at', null)
    : await supabase.from('tasks').update({ status: 'open', done_on: null }).eq('id', id);
  if (error) return fail(SAVE_FAILED);
  refresh();
  const leaving = leavingKey(task.source_key ?? '');
  redirect(leaving ? leavingHref(leaving.employeeId) : PATH);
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
