import type { NextRequest } from 'next/server';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { opensInline, type TrainingFile } from '@/lib/training-files';

/** 교육 사진, 자료, 증빙. 관리자만 열린다(RLS). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from('training_files').select('name, files(mime, size, storage_path)').eq('id', (await params).id).is('deleted_at', null).maybeSingle();
  const row = data as unknown as Pick<TrainingFile, 'name' | 'files'> | null;
  const { data: file } = row?.files ? await supabase.storage.from('training').download(row.files.storage_path) : { data: null };
  if (!row?.files || !file) return new Response('파일을 찾을 수 없습니다.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const inline = opensInline(row.files.mime) && !request.nextUrl.searchParams.has('download');
  return new Response(file, {
    headers: {
      'content-type': row.files.mime, 'content-disposition': `${inline ? 'inline' : 'attachment'}; filename="file"; filename*=UTF-8''${encodeURIComponent(row.name)}`,
      'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
    },
  });
}
