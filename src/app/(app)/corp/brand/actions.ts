'use server';

import { createHash, randomUUID } from 'node:crypto';
import { fail, NO_PERMISSION, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { detectImage, MAX_IMAGE_BYTES } from '@/lib/image';
import { createClient } from '@/lib/supabase/server';
import { addVersion, cancelVersion } from '@/lib/versioned';

const PATH = '/corp/brand';
const LABEL = { logo: '로고', seal: '직인' };

/** 새 파일을 올렸으면 저장하고 id를, 아니면 '그대로 사용'으로 고른 기존 파일 id를 돌려준다. */
async function resolveFile(kind: 'logo' | 'seal', form: FormData): Promise<{ id: string | null; error?: string }> {
  const file = form.get(kind);
  if (!(file instanceof File) || file.size === 0) return { id: String(form.get(`${kind}_file_id`) ?? '') || null };
  if (file.size > MAX_IMAGE_BYTES) return { id: null, error: `${LABEL[kind]} 파일은 2MB까지 올릴 수 있습니다.` };
  const bytes = new Uint8Array(await file.arrayBuffer());
  const image = detectImage(bytes);
  if (!image) return { id: null, error: `${LABEL[kind]}는 PNG, JPG, WebP 이미지만 올릴 수 있습니다.` };

  const supabase = await createClient();
  const storage_path = `${kind}/${randomUUID()}.${image.ext}`;
  const uploaded = await supabase.storage.from('brand').upload(storage_path, bytes, { contentType: image.mime });
  if (uploaded.error) return { id: null, error: `${LABEL[kind]} 파일을 올리지 못했습니다. 다시 시도해 주세요.` };
  const { data, error } = await supabase.from('files').insert({
    storage_bucket: 'brand', storage_path, mime: image.mime, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'),
  }).select('id').single();
  return error ? { id: null, error: `${LABEL[kind]} 정보를 저장하지 못했습니다. 다시 시도해 주세요.` } : { id: data.id };
}

export async function addBrand(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const primary_color = String(form.get('primary_color')).toLowerCase();
  if (!/^#[0-9a-f]{6}$/.test(primary_color)) return fail('색을 다시 골라 주세요.');
  const logo = await resolveFile('logo', form);
  if (logo.error) return fail(logo.error);
  const seal = await resolveFile('seal', form);
  if (seal.error) return fail(seal.error);
  return addVersion('brand_assets', PATH, form, { primary_color, logo_file_id: logo.id, seal_file_id: seal.id });
}

export async function cancelBrand(_prev: ActionState, form: FormData): Promise<ActionState> {
  return cancelVersion('brand_assets', PATH, form);
}
