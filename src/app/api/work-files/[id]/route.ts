import type { NextRequest } from 'next/server';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import type { WorkFile } from '@/lib/work';

/** 관리대장 첨부파일. 그 기록을 볼 수 있는 사람만 열린다(RLS). */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from('work_files').select('id, record_id, name, files(mime, size, storage_path)').eq('id', (await params).id).is('deleted_at', null).maybeSingle();
  const row = data as unknown as WorkFile | null;
  const { data: file } = row?.files ? await supabase.storage.from('work').download(row.files.storage_path) : { data: null };
  if (!row?.files || !file) return new Response('파일을 찾을 수 없습니다.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(file, {
    headers: {
      'content-type': row.files.mime,
      'content-disposition': `${request.nextUrl.searchParams.has('download') ? 'attachment' : 'inline'}; filename="file"; filename*=UTF-8''${encodeURIComponent(row.name)}`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
