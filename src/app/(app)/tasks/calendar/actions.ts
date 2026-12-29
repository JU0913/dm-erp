'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { PULL_VERSION, readSync, syncCalendar } from '@/lib/calendar-sync';
import { scriptUrl } from '@/lib/google-calendar';
import { CalendarError, checkCalendar } from '@/lib/google-calendar-send';
import { isSkipped, skipWords } from '@/lib/google-events';
import { createClient } from '@/lib/supabase/server';

const PATH = '/tasks/calendar';
const reason = (error: unknown) => { if (error instanceof CalendarError) return fail(error.message); throw error; };

export async function connectCalendar(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const url = scriptUrl(String(form.get('url') ?? ''));
  if (!url) return fail("주소가 올바르지 않습니다. 배포를 마친 창에서 '웹 앱' 아래의 주소를 복사해 주세요. https://script.google.com으로 시작하고 /exec로 끝납니다.");
  let version: number;
  try { version = (await checkCalendar(url)).version ?? 1; } catch (error) { return reason(error); }
  const supabase = await createClient();
  const { data, error } = await supabase.from('calendar_links').insert({ url }).select('id').single();
  if (error) return fail(error.code === '23505' ? '이미 연결되어 있습니다. 화면을 새로고침해 주세요.' : SAVE_FAILED);
  await supabase.from('calendar_sync').insert({ link_id: data.id, version });
  revalidatePath(PATH);
  return { ok: true, message: '연결했습니다.' };
}

const refresh = () => { revalidatePath('/tasks', 'layout'); revalidatePath('/'); };

/** 지금 맞춘다. 보내고, 새 코드로 바꿨으면 가져오기까지 한다. */
export async function sendCalendar(): Promise<ActionState> {
  const user = await requireUser();
  if (user.role !== 'admin') return fail(NO_PERMISSION);
  try {
    const { added, removed, pulled } = await syncCalendar(await createClient(), user.id, todayInSeoul(), true);
    refresh();
    return { ok: true, message: `맞췄습니다. 구글에 새로 넣은 일정 ${added}건, 지운 일정 ${removed}건${pulled === null ? '' : `, 구글에서 가져온 일정 ${pulled}건`}입니다.` };
  } catch (error) { return reason(error); }
}

/** 자동으로 맞추기를 켜고 끈다. */
export async function toggleAuto(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (user.role !== 'admin') return fail(NO_PERMISSION);
  const auto = form.get('id') === 'on';
  const { data, error } = await (await createClient()).from('calendar_links').update({ auto }).eq('created_by', user.id).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  if (!auto) { refresh(); return { ok: true, message: '자동으로 맞추기를 껐습니다.' }; }
  return sendCalendar();
}

/** 가져올 범위를 저장하고 바로 가져온다. 코드를 새것으로 바꾼 뒤에도 이 단추를 누른다. */
export async function savePull(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (user.role !== 'admin') return fail(NO_PERMISSION);
  const skip = skipWords(String(form.get('skip') ?? '')).join(', ');
  if (skip.length > 1000) return fail('가져오지 않을 말이 너무 많습니다. 1,000자 안으로 줄여 주세요.');
  const supabase = await createClient();
  const { data: link } = await supabase.from('calendar_links').select('id, url').eq('created_by', user.id).is('deleted_at', null).maybeSingle();
  if (!link) return fail('구글 캘린더 연결이 없습니다. 화면을 새로고침해 주세요.');
  if (((await readSync(supabase, link.id))?.version ?? 1) < PULL_VERSION) {
    try {
      if (((await checkCalendar(link.url)).version ?? 1) < PULL_VERSION) return fail('구글에는 아직 예전 코드가 있어 가져오지 못했습니다. 위의 순서대로 코드를 바꾸고, 배포할 때 버전을 꼭 \'새 버전\'으로 골랐는지 확인해 주세요.');
    } catch (error) { return reason(error); }
  }
  if ((await supabase.from('calendar_links').update({ mine: form.get('mine') === 'yes', skip }).eq('id', link.id)).error) return fail(SAVE_FAILED);
  return sendCalendar();
}

/** 그 제목을 '가져오지 않을 말'에 더하고, 가져온 것에서도 바로 뺀다. 구글 캘린더는 그대로다. */
export async function hideGoogle(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  if (user.role !== 'admin') return fail(NO_PERMISSION);
  // 쉼표는 말을 나누는 표시라서, 제목에 쉼표가 있으면 가장 긴 토막을 쓴다.
  const word = String(form.get('id') ?? '').split(',').map((w) => w.trim()).sort((a, b) => b.length - a.length)[0] ?? '';
  if (!word) return fail('숨길 일정을 찾지 못했습니다.');
  const supabase = await createClient();
  const { data: link } = await supabase.from('calendar_links').select('id, skip').eq('created_by', user.id).is('deleted_at', null).maybeSingle();
  if (!link) return fail('구글 캘린더 연결이 없습니다. 화면을 새로고침해 주세요.');
  const words = skipWords(`${link.skip},${word}`);
  const skip = words.join(', ');
  if (skip.length > 1000) return fail('숨긴 말이 너무 많습니다. 구글 캘린더 연동 화면에서 줄여 주세요.');
  const row = await readSync(supabase, link.id);
  const saved = await supabase.from('calendar_links').update({ skip }).eq('id', link.id);
  if (saved.error || (await supabase.from('calendar_sync').update({ events: (row?.events ?? []).filter((e) => !isSkipped(e.title, words)) }).eq('link_id', link.id)).error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `'${word}'이(가) 들어간 일정을 숨겼습니다.` };
}

export async function disconnectCalendar(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('calendar_links').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  // 가져온 사본도 비운다.
  await supabase.from('calendar_sync').update({ events: [], deleted_at: new Date().toISOString() }).eq('link_id', data[0].id);
  refresh();
  return { ok: true, message: '연결을 지웠습니다.' };
}
