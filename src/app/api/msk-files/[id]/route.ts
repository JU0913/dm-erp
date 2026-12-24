import type { NextRequest } from 'next/server';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

/** 근골격계 조사의 작업 사진과 양식 그림. 관리자만 열린다(RLS). */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from('msk_files').select('files(mime, storage_path)').eq('id', (await params).id).is('deleted_at', null).maybeSingle();
  const file = data?.files as unknown as { mime: string; storage_path: string } | null | undefined;
  const { data: blob } = file ? await supabase.storage.from('msk').download(file.storage_path) : { data: null };
  if (!file || !blob) return new Response('파일을 찾을 수 없습니다.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(blob, { headers: { 'content-type': file.mime, 'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff' } });
}
