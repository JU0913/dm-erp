'use server';

import { revalidatePath } from 'next/cache';
import { REGISTERS } from '@/config/registers';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { readFields } from '@/lib/company';
import { addDays } from '@/lib/dates';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { readHolidays } from '@/lib/leave-data';
import { createClient } from '@/lib/supabase/server';
import { autoDays, PLAIN, planDays, topicData } from '@/lib/tbm';
import { isDay, mondayOf, weekday, weekOf } from '@/lib/views';
import { isClosed, type WorkRecord } from '@/lib/work';
import { readWork, readWorkRecord } from '@/lib/work-data';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

const monday = (raw: FormDataEntryValue | null) => (isDay(raw) && mondayOf(raw) === raw ? raw : null);

type Client = Awaited<ReturnType<typeof createClient>>;
const siteId = async (supabase: Client) => (await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle()).data?.id ?? null;
/** 회의에서 이미 적은 것은 두고 주제에 딸린 칸만 바꾼다. */
const applyTopic = async (supabase: Client, record: WorkRecord, topic: WorkRecord) =>
  Boolean((await supabase.from('work_records').update({ title: topic.title, data: { ...record.data, ...topicData(topic) } }).eq('id', record.id).eq('updated_at', record.updated_at).neq('status', '완료').is('deleted_at', null).select('id')).data?.length);

/** 이번 주 남은 날과 다음 주에 요일별 주제를 자동으로 넣는다. TBM이나 홈을 열 때 한 번 부른다. */
export async function autoTbm(): Promise<number> {
  if ((await requireUser()).role !== 'admin') return 0;
  const supabase = await createClient();
  const today = todayInSeoul();
  const [records, topics, holidays, known] = await Promise.all([
    readWork(supabase, 'tbm'), readWork(supabase, 'tbm-topics'), readHolidays(supabase, today, addDays(today, 14)),
    // 지운 일지도 본다. 일부러 뺀 날에 다시 넣지 않는다.
    supabase.from('work_records').select('due_on').eq('menu', 'tbm').gte('due_on', today).lte('due_on', addDays(today, 14)),
  ]);
  if (known.error) return 0;
  const plan = planDays([...records, ...topics], autoDays(today, new Set(holidays.map((h) => h.day))), new Set(known.data.map((r) => r.due_on as string)));
  if (!plan.add.length && !plan.fill.length) return 0;
  const site_id = await siteId(supabase);
  const added = plan.add.length ? (await supabase.rpc('add_tbm_days', { rows: plan.add.map(({ day, topic }) => ({ site_id, title: topic.title, due_on: day, data: topicData(topic) })) })).data ?? 0 : 0;
  const filled = await Promise.all(plan.fill.map(({ record, topic }) => applyTopic(supabase, record, topic)));
  const count = Number(added) + filled.filter(Boolean).length;
  if (count) revalidatePath('/', 'layout');
  return count;
}

/** 그 주의 빈 평일마다 일지를 만든다. 지난 날은 무엇을 했는지 모르므로 주제를 비워 둔다. */
export async function makeWeek(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const from = monday(form.get('id'));
  if (!from) return fail(SAVE_FAILED);
  const supabase = await createClient();
  const today = todayInSeoul();
  const [records, topics, holidays] = await Promise.all([readWork(supabase, 'tbm'), readWork(supabase, 'tbm-topics'), readHolidays(supabase, from, addDays(from, 6))]);
  const off = new Set(holidays.map((h) => h.day));
  const empty = weekOf(records, from).days.filter((d) => !d.records.length && !off.has(d.day) && ![0, 6].includes(weekday(d.day))).map((d) => d.day);
  if (!empty.length) return fail('비어 있는 날이 없습니다.');
  const plan = new Map(planDays([...records, ...topics], empty.filter((d) => d >= today), new Set()).add.map((a) => [a.day, a.topic]));
  const site_id = await siteId(supabase);
  const rows = empty.map((day) => { const topic = plan.get(day); return { menu: 'tbm', site_id, title: topic?.title ?? PLAIN, status: '예정', due_on: day, data: topic ? topicData(topic) : {} }; });
  if ((await supabase.from('work_records').insert(rows)).error) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message: `${rows.length}일 일지를 만들었습니다.` };
}

/** 그날의 주제를 다른 것으로 바꾼다. */
export async function changeTopic(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const [record, topic] = await Promise.all([readWorkRecord(supabase, String(form.get('id'))), readWorkRecord(supabase, String(form.get('topic')))]);
  if (record?.menu !== 'tbm' || topic?.menu !== 'tbm-topics') return fail('주제를 골라 주세요.');
  if (isClosed(record)) return fail('확인을 마친 일지는 완료를 취소한 뒤 바꿀 수 있습니다.');
  if (!(await applyTopic(supabase, record, topic))) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message: '주제를 바꿨습니다.' };
}

/** 회의하면서 나온 것을 적는다. 오늘 작업, 참석자, 새로 찾은 위험. */
export async function noteTbm(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const record = await readWorkRecord(supabase, String(form.get('id')));
  if (record?.menu !== 'tbm') return fail(SAVE_FAILED);
  if (isClosed(record)) return fail('확인을 마친 일지는 완료를 취소한 뒤 고칠 수 있습니다.');
  const { values, error } = readFields(form, REGISTERS.tbm.fields.filter((f) => ['today', 'attendees', 'found'].includes(f.key)));
  if (error) return fail(error);
  if (Object.values(values).some((v) => typeof v === 'string' && hasResidentNo(v))) return fail(RESIDENT_NO_ERROR);
  const { data } = await supabase.from('work_records').update({ data: { ...record.data, ...values } }).eq('id', record.id).neq('status', '완료').is('deleted_at', null).select('id');
  if (!data?.length) return fail(SAVE_FAILED);
  revalidatePath('/', 'layout');
  return { ok: true, message: '적었습니다.' };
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
