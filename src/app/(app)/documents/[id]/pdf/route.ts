import type { NextRequest } from 'next/server';
import { requireUser } from '@/lib/auth';
import { getDocument } from '@/lib/documents';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const supabase = await createClient();
  const doc = await getDocument(supabase, (await params).id);
  const { data: file } = doc?.pdf_file_id
    ? await supabase.from('files').select('storage_path').eq('id', doc.pdf_file_id).maybeSingle()
    : { data: null };
  const { data: pdf } = file ? await supabase.storage.from('documents').download(file.storage_path) : { data: null };
  if (!doc || !pdf) return new Response('PDF를 찾을 수 없습니다.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });

  const disposition = request.nextUrl.searchParams.has('download') ? 'attachment' : 'inline';
  return new Response(pdf, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': `${disposition}; filename="document.pdf"; filename*=UTF-8''${encodeURIComponent(`${doc.doc_no}.pdf`)}`,
      'cache-control': 'private, no-store',
    },
  });
}
