'use server';

import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { findCorpPaper, isPdf, MAX_PAPER_BYTES } from '@/lib/corp-papers';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { detectImage } from '@/lib/image';
import { createClient } from '@/lib/supabase/server';

const PATH = '/corp/papers';
const BOOKS = '/corp/bankbooks';

export async function uploadPaper(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const kind = findCorpPaper(form.get('kind'));
  if (!kind) return fail(SAVE_FAILED);
  const dated_on = String(form.get('dated_on') ?? '');
  const note = String(form.get('note') ?? '').trim();
  const bank = kind.key === 'bankbook' ? String(form.get('bank') ?? '').trim() : '';
  const file = form.get('file');
  if (!isDate(dated_on) || dated_on > todayInSeoul()) return fail(`${kind.date}을 확인해 주세요. 오늘보다 뒤일 수 없습니다.`);
  if (note.length > 200) return fail('메모는 200자까지 쓸 수 있습니다.');
  if (kind.key === 'bankbook' && (!bank || bank.length > 50)) return fail('은행 이름을 50자 안으로 적어 주세요.');
  if (kind.key === 'bankbook' && /\d{6,}|\d-\d{2,}-\d/.test(`${bank} ${note}`)) return fail('은행 이름과 메모에는 계좌번호를 적지 마세요. 번호는 계좌 메뉴에 적습니다.');
  if (hasResidentNo(note)) return fail(RESIDENT_NO_ERROR);
  if (!(file instanceof File) || file.size === 0) return fail('파일을 골라 주세요.');
  if (file.size > MAX_PAPER_BYTES) return fail('파일은 20MB까지 올릴 수 있습니다.');
  if (form.get('masked') !== 'on') return fail('주민등록번호가 보이지 않는지 확인하고 체크해 주세요.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = isPdf(bytes) ? { mime: 'application/pdf', ext: 'pdf' } : detectImage(bytes);
  if (!type) return fail('PDF나 사진(PNG, JPG, WebP)만 올릴 수 있습니다. 한글·워드 파일은 PDF로 저장해서 올려 주세요.');

  const supabase = await createClient();
  const storage_path = `${kind.key}/${randomUUID()}.${type.ext}`;
  const uploaded = await supabase.storage.from('corp').upload(storage_path, bytes, { contentType: type.mime });
  if (uploaded.error) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  const saved = await supabase.from('files').insert({ storage_bucket: 'corp', storage_path, mime: type.mime, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }).select('id').single();
  if (saved.error) return fail(SAVE_FAILED);
  const { data: added, error } = await supabase.from('corp_papers').insert({ kind: kind.key, bank, dated_on, note, file_id: saved.data.id }).select('id').single();
  if (error) return fail(SAVE_FAILED);
  revalidatePath(kind.key === 'bankbook' ? BOOKS : PATH);
  redirect(kind.key === 'bankbook' ? `${BOOKS}?id=${added.id}` : `${PATH}?kind=${kind.key}`);
}

export async function deletePaper(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data, error } = await supabase.from('corp_papers').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('kind');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath(data[0].kind === 'bankbook' ? BOOKS : PATH);
  redirect(data[0].kind === 'bankbook' ? BOOKS : `${PATH}?kind=${data[0].kind}`);
}
