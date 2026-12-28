'use server';

import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { addDays } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { readHolidays } from '@/lib/leave-data';
import { createClient } from '@/lib/supabase/server';
import { isDay, mondayOf, weekday, weekOf } from '@/lib/views';
import { isClosed } from '@/lib/work';
import { readWork } from '@/lib/work-data';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

const monday = (raw: FormDataEntryValue | null) => (isDay(raw) && mondayOf(raw) === raw ? raw : null);

/** 그 주의 빈 평일마다 일지를 만든다. 같은 요일에 마지막으로 한 작업과 위험요인을 가져온다. */
export async function makeWeek(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const from = monday(form.get('id'));
  if (!from) return fail(SAVE_FAILED);
  const supabase = await createClient();
  const [records, holidays] = await Promise.all([readWork(supabase, 'tbm'), readHolidays(supabase, from, addDays(from, 6))]);
  const off = new Set(holidays.map((h) => h.day));
  const empty = weekOf(records, from).days.filter((d) => !d.records.length && !off.has(d.day) && ![0, 6].includes(weekday(d.day)));
  if (!empty.length) return fail('비어 있는 날이 없습니다.');
  const { data: site } = await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  const rows = empty.map(({ day }) => {
    const past = records.filter((r) => r.due_on && r.due_on < day).sort((a, b) => b.due_on!.localeCompare(a.due_on!));
    const last = past.find((r) => weekday(r.due_on!) === weekday(day));
    return { menu: 'tbm', site_id: site?.id ?? null, title: last?.title ?? '작업 전 안전점검회의', status: '예정', risk: last?.risk ?? '보통', due_on: day, owner_id: last?.owner_id ?? null, equipment_id: last?.equipment_id ?? null, data: { hazard: last?.data.hazard ?? null, action: last?.data.action ?? null, attendees: (last ?? past[0])?.data.attendees ?? null } };
  });
  if ((await supabase.from('work_records').insert(rows)).error) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message: `${rows.length}일 일지를 만들었습니다.` };
}

/** 서명한 주간 일지 한 장을 그 주의 오늘까지 기록에 모두 붙이고 완료로 바꾼다. */
export async function signWeek(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const from = monday(form.get('week'));
  if (!from) return fail(SAVE_FAILED);
  const upload = await readUpload(form);
  if (!upload) return fail('파일을 골라 주세요.');
  if ('error' in upload) return fail(upload.error);
  const supabase = await createClient();
  const today = todayInSeoul();
  const mine = weekOf(await readWork(supabase, 'tbm'), from).days.flatMap((d) => d.records).filter((r) => r.due_on && r.due_on <= today);
  if (!mine.length) return fail('오늘까지 적은 일지가 없습니다.');
  const stored = await putFile(supabase, 'tbm', upload);
  if (!stored) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  // files 표의 한 줄을 같이 가리켜 파일은 하나만 둔다.
  if (!(await attachFile(supabase, mine[0].id, stored))) return fail(SAVE_FAILED);
  if (mine.length > 1) {
    const { data: first } = await supabase.from('work_files').select('file_id').eq('record_id', mine[0].id).is('deleted_at', null).order('created_at', { ascending: false }).limit(1).single();
    if (!first || (await supabase.from('work_files').insert(mine.slice(1).map((r) => ({ record_id: r.id, file_id: first.file_id, name: stored.name })))).error) return fail('첫날 일지에만 파일을 붙였습니다. 다시 올려 주세요.');
  }
  for (const r of mine.filter((x) => !isClosed(x))) {
    const { error } = await supabase.from('work_records').update({ status: '완료', done_on: r.due_on, evidence: '첨부 파일' }).eq('id', r.id).neq('status', '완료').is('deleted_at', null);
    if (error) return fail('파일은 붙였지만 완료로 바꾸지 못한 날이 있습니다. 화면을 새로 고쳐 확인해 주세요.');
  }
  revalidatePath('/', 'layout');
  return { ok: true, message: `${mine.length}일 일지에 붙이고 확인 완료로 바꿨습니다.` };
}
