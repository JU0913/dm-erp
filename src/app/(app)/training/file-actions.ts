'use server';

import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { FILE_KINDS, isProof, type FileKind } from '@/config/training-docs';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { MAX_PAPER_BYTES } from '@/lib/corp-papers';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { browserUrl } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { checkFile, detectFile, extOf, mimeOf } from '@/lib/training-files';

type Client = Awaited<ReturnType<typeof createClient>>;
type Place = { kind: FileKind; course: string; session: string | null };
const UUID = /^[0-9a-f-]{36}$/;
const isAdmin = async () => (await requireUser()).role === 'admin';
const refresh = () => { for (const path of ['/training', '/training/sessions', '/training/files']) revalidatePath(path); };

/** 붙일 자리가 맞는지. 교육자료는 교육 종류에, 나머지는 한 번의 교육에 붙는다. */
async function placeOf(supabase: Client, kind: unknown, id: string): Promise<Place | null> {
  if (!UUID.test(id) || !(FILE_KINDS as readonly unknown[]).includes(kind)) return null;
  if (kind === '교육자료') {
    const { data } = await supabase.from('training_courses').select('id').eq('id', id).is('deleted_at', null).maybeSingle();
    return data && { kind, course: data.id, session: null };
  }
  const { data } = await supabase.from('training_sessions').select('id, course_id').eq('id', id).is('deleted_at', null).maybeSingle();
  return data && isProof(kind) ? { kind, course: data.course_id, session: data.id } : null;
}
async function record(supabase: Client, place: Place, path: string, name: string, bytes: Uint8Array, mime: string) {
  const saved = await supabase.from('files').insert({ storage_bucket: 'training', storage_path: path, mime, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }).select('id').single();
  if (saved.error) return false;
  return !(await supabase.from('training_files').insert({ course_id: place.course, session_id: place.session, kind: place.kind, file_id: saved.data.id, name: name.slice(0, 200) })).error;
}

type Ticket = { ok: true; url: string; path: string; mime: string } | { ok: false; message: string };
/** 사진과 교육자료는 브라우저가 저장소로 바로 올린다. 한 번만 쓰는 주소를 만들어 준다. */
export async function startUpload(kind: string, id: string, name: string, size: number): Promise<Ticket> {
  if (!(await isAdmin())) return { ok: false, message: NO_PERMISSION };
  const supabase = await createClient();
  const place = await placeOf(supabase, kind, id);
  if (!place || (kind !== '사진' && kind !== '교육자료')) return { ok: false, message: SAVE_FAILED };
  const problem = checkFile(place.kind, name, size) ?? (hasResidentNo(name) ? RESIDENT_NO_ERROR : undefined);
  if (problem) return { ok: false, message: problem };
  const path = `${place.course}/${randomUUID()}.${extOf(name)}`;
  const { data, error } = await supabase.storage.from('training').createSignedUploadUrl(path);
  return error ? { ok: false, message: '파일을 올리지 못했습니다. 다시 시도해 주세요.' } : { ok: true, url: browserUrl(data.signedUrl), path, mime: mimeOf(name)! };
}
/** 올라간 파일을 확인하고 목록에 넣는다. */
export async function finishUpload(kind: string, id: string, name: string, path: string): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const place = await placeOf(supabase, kind, id);
  if (!place || !path.startsWith(`${place.course}/`) || !/^[0-9a-f-]{36}\/[0-9a-f-]{36}\.[a-z0-9]{2,4}$/.test(path)) return fail(SAVE_FAILED);
  if ((await supabase.from('files').select('id').eq('storage_bucket', 'training').eq('storage_path', path).maybeSingle()).data) return fail(SAVE_FAILED);
  const { data: blob } = await supabase.storage.from('training').download(path);
  if (!blob) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const mime = detectFile(bytes);
  if (!mime || mime !== mimeOf(path) || checkFile(place.kind, name, bytes.length) || hasResidentNo(name)) return fail('파일 내용이 이름의 형식과 다릅니다. 원래 프로그램에서 다시 저장해 주세요.');
  if (!(await record(supabase, place, path, name, bytes, mime))) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '올렸습니다.' };
}
/** 서명본, 수료증, 발송내역, 실시확인서. 주민등록번호를 가렸는지 확인받는다. */
export async function addProof(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const supabase = await createClient();
  const place = await placeOf(supabase, form.get('kind'), String(form.get('id')));
  const file = form.get('file');
  if (!place?.session) return fail('무슨 서류인지 골라 주세요.');
  if (!(file instanceof File)) return fail('파일을 골라 주세요.');
  const problem = checkFile(place.kind, file.name, file.size) ?? (file.size > MAX_PAPER_BYTES ? '파일은 20MB까지 올릴 수 있습니다.' : undefined);
  if (problem) return fail(problem);
  if (form.get('masked') !== 'on') return fail('주민등록번호가 보이지 않는지 확인하고 체크해 주세요.');
  if (hasResidentNo(file.name)) return fail(RESIDENT_NO_ERROR);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const mime = detectFile(bytes);
  if (!mime || mime !== mimeOf(file.name)) return fail('파일 내용이 이름의 형식과 다릅니다. PDF나 사진으로 다시 저장해 주세요.');
  const path = `${place.course}/${randomUUID()}.${extOf(file.name)}`;
  if ((await supabase.storage.from('training').upload(path, bytes, { contentType: mime })).error) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  if (!(await record(supabase, place, path, file.name, bytes, mime))) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `${place.kind}을(를) 올렸습니다.` };
}
export async function deleteTrainingFile(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await isAdmin())) return fail(NO_PERMISSION);
  const { data, error } = await (await createClient()).from('training_files').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '삭제했습니다.' };
}
