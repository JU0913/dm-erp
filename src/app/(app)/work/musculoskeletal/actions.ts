'use server';

import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { AiError, aiReady, checkLaw, draftUnit, drawIdeas, writeHandout, type LawCheck } from '@/lib/ai';
import { requireUser } from '@/lib/auth';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { detectImage } from '@/lib/image';
import { readAnswers, readContent, readDrawings, readHandout, readHazards, readLaw, readMarks, readReba, textsOf, type Content, type Drawing, type Handout, type Mark, type Reba, type Unit } from '@/lib/msk';
import { MSK, readStaff, readSurvey, readSurveys, startContent, type Survey } from '@/lib/msk-data';
import { createClient } from '@/lib/supabase/server';
import { workHref } from '@/lib/work';
import { readWorkRecord } from '@/lib/work-data';

type Client = Awaited<ReturnType<typeof createClient>>;
type Result<T> = ({ ok: true } & T) | { ok: false; message: string };
const no = (message: string) => ({ ok: false as const, message });
const MAX_PHOTO = 10 * 1024 * 1024;
const admin = async () => ((await requireUser()).role === 'admin' ? createClient() : null);

export async function startSurvey(_prev: ActionState, form: FormData): Promise<ActionState> {
  const supabase = await admin();
  if (!supabase) return fail(NO_PERMISSION);
  const record = await readWorkRecord(supabase, String(form.get('id')));
  if (!record || record.menu !== MSK || record.status === '완료') return fail(SAVE_FAILED);
  const today = todayInSeoul();
  const [staff, surveys] = await Promise.all([readStaff(supabase, today), readSurveys(supabase)]);
  if (!surveys.some((s) => s.record_id === record.id)) {
    const { data: site } = await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
    const { error } = await supabase.from('msk_surveys').insert({ record_id: record.id, site_id: site?.id ?? null, content: startContent(record, staff, surveys, today) });
    if (error) return fail(SAVE_FAILED);
    if (record.status === '예정') await supabase.from('work_records').update({ status: '진행 중' }).eq('id', record.id);
  }
  revalidatePath('/', 'layout');
  redirect(workHref(record));
}

/** 고칠 수 있는 조사만 준다. 완료한 조사는 완료를 취소해야 고친다. */
async function open(supabase: Client, id: string): Promise<Survey | string> {
  const survey = await readSurvey(supabase, id);
  const record = survey && await readWorkRecord(supabase, survey.record_id);
  if (!survey || !record) return SAVE_FAILED;
  return record.status === '완료' ? '완료한 조사입니다. 고치려면 마무리에서 완료를 먼저 취소해 주세요.' : survey;
}
export async function saveSurvey(id: string, version: string, raw: Content): Promise<Result<{ version: string }>> {
  const supabase = await admin();
  if (!supabase) return no(NO_PERMISSION);
  const survey = await open(supabase, id);
  if (typeof survey === 'string') return no(survey);
  const content = readContent(raw);
  if (textsOf(content).some((t) => !t.startsWith('<svg') && hasResidentNo(t))) return no(RESIDENT_NO_ERROR);
  // 다른 창에서 먼저 저장했으면 덮어쓰지 않는다.
  const { data, error } = await supabase.from('msk_surveys').update({ content }).eq('id', id).eq('updated_at', version).select('updated_at');
  if (error) return no(SAVE_FAILED);
  if (!data.length) return no('다른 창에서 먼저 저장한 내용이 있습니다. 화면을 새로 고친 뒤 다시 적어 주세요.');
  return { ok: true, version: data[0].updated_at };
}

export async function saveAnswer(survey: string, person: string, dept: string, raw: unknown): Promise<Result<object>> {
  const supabase = await admin();
  if (!supabase) return no(NO_PERMISSION);
  const found = await open(supabase, survey);
  if (typeof found === 'string') return no(found);
  if (!found.content.targets.some((t) => t.id === person)) return no('대상 직원을 먼저 저장해 주세요.');
  const row = { dept: dept.slice(0, 50), answers: readAnswers(raw) };
  const changed = await supabase.from('msk_answers').update(row).eq('survey_id', survey).eq('person', person).is('deleted_at', null).select('id');
  if (changed.error) return no(SAVE_FAILED);
  if (!changed.data.length && (await supabase.from('msk_answers').insert({ survey_id: survey, person, ...row })).error) return no('저장하지 못했습니다. 건강정보를 볼 수 있게 지정받았는지 확인해 주세요.');
  return { ok: true };
}
export async function removeAnswer(survey: string, person: string): Promise<Result<object>> {
  const supabase = await admin();
  if (!supabase) return no(NO_PERMISSION);
  const { error } = await supabase.from('msk_answers').update({ deleted_at: new Date().toISOString() }).eq('survey_id', survey).eq('person', person).is('deleted_at', null);
  return error ? no(SAVE_FAILED) : { ok: true };
}

async function store(supabase: Client, file: unknown, slot: 'photo' | 'reba' | 'tasks', survey: string | null): Promise<Result<{ id: string }>> {
  if (!(file instanceof File) || !file.size) return no('파일을 골라 주세요.');
  if (file.size > MAX_PHOTO) return no('사진이 너무 큽니다. 다시 골라 주세요.');
  if (hasResidentNo(file.name)) return no(RESIDENT_NO_ERROR);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = detectImage(bytes);
  if (!type || type.ext === 'webp') return no('사진은 JPG나 PNG만 올릴 수 있습니다.');
  const path = `${survey ?? 'form'}/${randomUUID()}.${type.ext}`;
  if ((await supabase.storage.from('msk').upload(path, bytes, { contentType: type.mime })).error) return no('사진을 올리지 못했습니다. 다시 시도해 주세요.');
  const saved = await supabase.from('files').insert({ storage_bucket: 'msk', storage_path: path, mime: type.mime, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }).select('id').single();
  if (saved.error) return no(SAVE_FAILED);
  const made = await supabase.from('msk_files').insert({ survey_id: survey, slot, file_id: saved.data.id, name: file.name.slice(0, 200) || '사진.jpg' }).select('id').single();
  return made.error ? no(SAVE_FAILED) : { ok: true, id: made.data.id };
}
export async function addPhoto(form: FormData): Promise<Result<{ id: string }>> {
  const supabase = await admin();
  if (!supabase) return no(NO_PERMISSION);
  const survey = await open(supabase, String(form.get('survey')));
  return typeof survey === 'string' ? no(survey) : store(supabase, form.get('file'), 'photo', survey.id);
}
/** 보내주신 양식 PDF에서 떼어 낸 그림. 새로 올리면 예전 것을 대신한다. */
export async function saveFormArt(form: FormData): Promise<Result<object>> {
  const supabase = await admin();
  if (!supabase) return no(NO_PERMISSION);
  for (const slot of ['reba', 'tasks'] as const) {
    const { data: old } = await supabase.from('msk_files').select('id').eq('slot', slot).is('deleted_at', null);
    const made = await store(supabase, form.get(slot), slot, null);
    if (!made.ok) return made;
    if (old?.length) await supabase.from('msk_files').update({ deleted_at: new Date().toISOString() }).in('id', old.map((o) => o.id));
  }
  revalidatePath('/work/musculoskeletal');
  return { ok: true };
}

// ── AI. 단추를 누를 때만 사진과 작업 내용이 나간다. 직원 이름과 증상조사 답은 보내지 않는다. ──
const NO_KEY = 'AI 키가 아직 없습니다. ERP 폴더의 DM_ERP_ai_key를 두 번 클릭해 넣어 주세요.';
async function withAi<T extends object>(id: string, work: (survey: Survey, supabase: Client) => Promise<T | string>): Promise<Result<T>> {
  const supabase = await admin();
  if (!supabase) return no(NO_PERMISSION);
  if (!aiReady()) return no(NO_KEY);
  const survey = await open(supabase, id);
  if (typeof survey === 'string') return no(survey);
  try {
    const made = await work(survey, supabase);
    return typeof made === 'string' ? no(made) : { ok: true, ...made };
  } catch (error) { return no(error instanceof AiError ? error.message : 'AI가 답하지 못했습니다. 다시 눌러 주세요.'); }
}
const pick = (c: Content, id: string) => c.jobs.flatMap((job) => job.units.map((unit) => ({ job, unit }))).find((x) => x.unit.id === id);

export type Draft = { marks: { file: string; marks: Mark[] }[]; hazards: Unit['hazards']; state: string; opinion: string; problem: string; solution: string; reba: Reba | null };
export async function aiDraft(survey: string, unit: string): Promise<Result<{ draft: Draft }>> {
  return withAi(survey, async ({ content }, supabase) => {
    const found = pick(content, unit);
    if (!found?.unit.burdens.length) return '체크리스트에서 부담작업을 먼저 체크해 주세요.';
    const photos = await Promise.all(found.unit.photos.map(async (p) => {
      const { data } = await supabase.from('msk_files').select('files(mime, storage_path)').eq('id', p.file).is('deleted_at', null).maybeSingle();
      const file = data?.files as unknown as { mime: string; storage_path: string } | null | undefined;
      const { data: blob } = file ? await supabase.storage.from('msk').download(file.storage_path) : { data: null };
      return file && blob ? { file: p.file, w: p.w, h: p.h, mime: file.mime, data: Buffer.from(await blob.arrayBuffer()).toString('base64') } : null;
    }));
    const sent = photos.filter((p) => p !== null);
    if (!sent.length) return '작업 사진을 먼저 올려 주세요.';
    // 이름과 메모는 보내지 않는다.
    const made = await draftUnit(found.job, { ...found.unit, worker: '', note: '' }, sent);
    const marks = (made.photos ?? []).flatMap((p) => { const at = sent[p.index]; return at ? [{ file: at.file, marks: readMarks(p.marks.filter((m) => m.x >= 0 && m.y >= 0 && m.x <= at.w && m.y <= at.h).map((m) => ({ part: m.part, x: m.x / at.w, y: m.y / at.h }))) }] : []; });
    const { adds, ...score } = made.reba ?? { adds: [] };
    const cut = (t: unknown, n: number) => String(t ?? '').slice(0, n);
    return { draft: { marks, hazards: readHazards(made.hazards).slice(0, 4), state: cut(made.state, 1000), opinion: cut(made.opinion, 1000), problem: cut(made.problem, 400), solution: cut(made.solution, 400), reba: readReba({ score, adds }) } };
  });
}
export async function aiDraw(survey: string, unit: string): Promise<Result<{ drawings: Drawing[] }>> {
  return withAi(survey, async ({ content }) => {
    const found = pick(content, unit);
    if (!found?.unit.burdens.length || !(found.unit.opinion || found.unit.solution)) return '개선의견을 먼저 적어 주세요.';
    const drawings = readDrawings((await drawIdeas(found.job, { ...found.unit, worker: '', note: '' })).drawings);
    return drawings.length ? { drawings } : '그림을 만들지 못했습니다. 다시 누르거나 기본 그림을 골라 주세요.';
  });
}
export async function aiHandout(survey: string): Promise<Result<{ handout: Handout }>> {
  return withAi(survey, async ({ content }) => { const handout = readHandout({ ...(await writeHandout(content)), by: 'ai' }); return handout ? { handout } : '교육자료를 만들지 못했습니다. 다시 눌러 주세요.'; });
}
export async function aiLaw(survey: string): Promise<Result<{ check: LawCheck; today: string }>> {
  return withAi(survey, async ({ content }) => {
    const today = todayInSeoul();
    const made = await checkLaw(content.law.sections, today);
    const sections = readLaw(made.sections);
    const sources = (made.sources ?? []).filter((s) => { try { const { protocol, hostname } = new URL(s.url); return protocol === 'https:' && /(^|\.)(law\.go\.kr|moel\.go\.kr|kosha\.or\.kr)$/.test(hostname); } catch { return false; } }).slice(0, 8);
    if (!sources.length) return '공식 사이트에서 확인한 자료가 없습니다. 잠시 뒤에 다시 눌러 주세요.';
    return { today, check: { changed: Boolean(made.changed) && sections.length === 5, summary: String(made.summary ?? '').slice(0, 600), sections: sections.length === 5 ? sections : content.law.sections, sources } };
  });
}
