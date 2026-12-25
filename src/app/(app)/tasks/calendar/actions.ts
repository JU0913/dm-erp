'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { scriptUrl } from '@/lib/google-calendar';
import { CalendarError, checkCalendar, readEvents, sendEvents } from '@/lib/google-calendar-send';
import { createClient } from '@/lib/supabase/server';

const PATH = '/tasks/calendar';
const reason = (error: unknown) => { if (error instanceof CalendarError) return fail(error.message); throw error; };

export async function connectCalendar(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const url = scriptUrl(String(form.get('url') ?? ''));
  if (!url) return fail("주소가 올바르지 않습니다. 배포를 마친 창에서 '웹 앱' 아래의 주소를 복사해 주세요. https://script.google.com으로 시작하고 /exec로 끝납니다.");
  try { await checkCalendar(url); } catch (error) { return reason(error); }
  const { error } = await (await createClient()).from('calendar_links').insert({ url });
  if (error) return fail(error.code === '23505' ? '이미 연결되어 있습니다. 화면을 새로고침해 주세요.' : SAVE_FAILED);
  revalidatePath(PATH);
  return { ok: true, message: '연결했습니다.' };
}

export async function sendCalendar(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data: link } = await supabase.from('calendar_links').select('id, url').eq('id', String(form.get('id'))).is('deleted_at', null).maybeSingle();
  if (!link) return fail('구글 캘린더 연결이 없습니다. 화면을 새로고침해 주세요.');
  const today = todayInSeoul();
  const events = await readEvents(supabase, today);
  let result: Awaited<ReturnType<typeof sendEvents>>;
  try { result = await sendEvents(link.url, today, events); } catch (error) { return reason(error); }
  await supabase.from('calendar_links').update({ sent_at: new Date().toISOString(), sent_count: events.length }).eq('id', link.id);
  revalidatePath(PATH);
  const { added, removed } = result;
  return { ok: true, message: added || removed ? `보냈습니다. 새로 넣은 일정 ${added}건, 지운 일정 ${removed}건입니다.` : '캘린더가 이미 최신입니다.' };
}

export async function disconnectCalendar(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { data, error } = await (await createClient()).from('calendar_links').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath(PATH);
  return { ok: true, message: '연결을 지웠습니다.' };
}
