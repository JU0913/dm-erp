import type { NextRequest } from 'next/server';
import { requireUser } from '@/lib/auth';
import { bundleBooks } from '@/lib/bankbook-pdf';
import { CORP_PAPER_COLUMNS, type CorpPaper } from '@/lib/corp-papers';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';

const say = (text: string, status: number) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8' } });
/** 고른 통장사본을 PDF 하나로 연다. 관리자만 볼 수 있다(RLS에서도 막는다). */
export async function GET(request: NextRequest) {
  if ((await requireUser()).role !== 'admin') return say('권한이 없습니다.', 403);
  const ids = [...new Set(request.nextUrl.searchParams.getAll('id'))].filter((id) => /^[0-9a-f-]{36}$/.test(id)).slice(0, 20);
  if (!ids.length) return say('인쇄할 통장을 골라 주세요.', 400);
  const supabase = await createClient();
  const { data } = await supabase.from('corp_papers').select(CORP_PAPER_COLUMNS).eq('kind', 'bankbook').in('id', ids).is('deleted_at', null);
  const rows = (data ?? []) as unknown as CorpPaper[];
  const files = await Promise.all(ids.map(async (id) => {
    const file = rows.find((r) => r.id === id)?.files;
    const got = file && (await supabase.storage.from('corp').download(file.storage_path)).data;
    return got ? { mime: file.mime, bytes: new Uint8Array(await got.arrayBuffer()) } : null;
  }));
  if (files.some((f) => !f)) return say('파일을 찾을 수 없습니다. 통장사본 화면을 새로 고쳐 주세요.', 404);
  try {
    const pdf = await bundleBooks(files.filter((f) => f !== null), request.nextUrl.searchParams.get('two') === 'on');
    return new Response(pdf as Uint8Array<ArrayBuffer>, { headers: {
      'content-type': 'application/pdf', 'content-disposition': `inline; filename="bankbooks.pdf"; filename*=UTF-8''${encodeURIComponent(`통장사본_${todayInSeoul()}.pdf`)}`, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff',
    } });
  } catch { return say('묶을 수 없는 파일이 있습니다. 통장사본 화면에서 하나씩 크게 열어 인쇄하거나, PDF·JPG·PNG 파일로 다시 올려 주세요.', 422); }
}
