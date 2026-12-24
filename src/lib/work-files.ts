import 'server-only';
import { createHash, randomUUID } from 'node:crypto';
import { isPdf, MAX_PAPER_BYTES } from '@/lib/corp-papers';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { detectImage } from '@/lib/image';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
export type Upload = { bytes: Uint8Array; mime: string; ext: string; name: string };
type Stored = Upload & { path: string };

/** 폼의 파일을 확인한다. 고르지 않았으면 null. trusted는 주민등록번호가 들어갈 일이 없는 제품 자료다. */
export async function readUpload(form: FormData, trusted = false): Promise<Upload | { error: string } | null> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return null;
  if (file.size > MAX_PAPER_BYTES) return { error: '파일은 20MB까지 올릴 수 있습니다.' };
  if (!trusted && form.get('masked') !== 'on') return { error: '주민등록번호가 보이지 않는지 확인하고 체크해 주세요.' };
  if (hasResidentNo(file.name)) return { error: RESIDENT_NO_ERROR };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = isPdf(bytes) ? { mime: 'application/pdf', ext: 'pdf' } : detectImage(bytes);
  if (!type) return { error: 'PDF나 사진(PNG, JPG, WebP)만 올릴 수 있습니다. 한글·워드·엑셀 파일은 PDF로 저장해서 올려 주세요.' };
  return { bytes, ...type, name: file.name.slice(0, 200) || `첨부.${type.ext}` };
}
export async function putFile(supabase: Client, menu: string, upload: Upload): Promise<Stored | null> {
  const path = `${menu}/${randomUUID()}.${upload.ext}`;
  return (await supabase.storage.from('work').upload(path, upload.bytes, { contentType: upload.mime })).error ? null : { ...upload, path };
}
export async function attachFile(supabase: Client, recordId: string, { path, mime, bytes, name }: Stored): Promise<boolean> {
  const saved = await supabase.from('files').insert({ storage_bucket: 'work', storage_path: path, mime, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }).select('id').single();
  return !saved.error && !(await supabase.from('work_files').insert({ record_id: recordId, file_id: saved.data.id, name })).error;
}
