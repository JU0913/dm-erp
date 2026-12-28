import type { NextRequest } from 'next/server';
import { requireUser } from '@/lib/auth';
import { CORP_PAPER_COLUMNS, findCorpPaper, type CorpPaper } from '@/lib/corp-papers';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from('corp_papers').select(CORP_PAPER_COLUMNS).eq('id', (await params).id).is('deleted_at', null).maybeSingle();
  const paper = data as unknown as CorpPaper | null;
  const { data: file } = paper?.files ? await supabase.storage.from('corp').download(paper.files.storage_path) : { data: null };
  if (!paper?.files || !file) return new Response('파일을 찾을 수 없습니다.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  const name = `${[findCorpPaper(paper.kind)?.label, paper.bank].filter(Boolean).join('_')}_${paper.dated_on}.${paper.files.storage_path.split('.').at(-1)}`;
  return new Response(file, {
    headers: {
      'content-type': paper.files.mime,
      'content-disposition': `${request.nextUrl.searchParams.has('download') ? 'attachment' : 'inline'}; filename="paper"; filename*=UTF-8''${encodeURIComponent(name)}`,
      'cache-control': 'private, no-store',
      'x-content-type-options': 'nosniff',
    },
  });
}
