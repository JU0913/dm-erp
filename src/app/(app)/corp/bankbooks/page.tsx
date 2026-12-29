import { ExternalLink, Printer, Upload } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PageHead } from '@/components/ui/board';
import { MaskFileInput } from '@/components/ui/mask-file';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { BANKBOOK, BANKS, CORP_PAPER_COLUMNS, latestBooks, type CorpPaper } from '@/lib/corp-papers';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { deletePaper, uploadPaper } from '../papers/actions';

export const metadata: Metadata = { title: '통장사본 | 디엠 ERP' };
const PATH = '/corp/bankbooks';
const fileOf = (p: CorpPaper) => `/corp/papers/${p.id}/file`;
type Params = Promise<{ bank?: string }>;

async function Books({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { bank } = await searchParams;
  const { data, error } = await (await createClient()).from('corp_papers').select(CORP_PAPER_COLUMNS).eq('kind', BANKBOOK.key).is('deleted_at', null).order('dated_on', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw new Error('통장사본을 읽지 못했습니다.');
  const rows = data as unknown as CorpPaper[];
  const books = latestBooks(rows);
  const old = rows.filter((r) => !books.includes(r));
  const label = 'block space-y-1.5 text-sm font-medium';
  return (
    <div className="space-y-4">
      <PageHead title="통장사본" sub={books.length ? `${books.length}개 통장 · 은행마다 가장 최근 것이 나옵니다` : '아직 올린 통장사본이 없습니다'} />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_21rem]">
        {books.length === 0 ? <p className="rounded-2xl border border-dashed border-stone-300 p-10 text-center text-sm text-stone-600">은행을 고르고 파일을 올리면 여기에 모입니다. 은행마다 한 번씩 올리세요.</p> : (
          <form action={`${PATH}/print`} target="_blank" aria-label="통장사본 인쇄" className="space-y-3">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 text-sm">
              <button className={primaryButton}><Printer aria-hidden className="size-4" />체크한 통장 인쇄</button>
              <label className="flex min-h-10 items-center gap-2"><input type="checkbox" name="two" className="size-4 accent-orange-600" />종이 한 장에 두 개씩</label>
              <span className="text-stone-600">한 파일로 열립니다. 거기서 인쇄하거나 내려받으세요.</span></div>
            <ul className="grid gap-3 sm:grid-cols-2">{books.map((b) => (
              <li key={b.id} className="overflow-hidden rounded-2xl border border-stone-200 bg-white text-sm">
                <label className="flex min-h-12 cursor-pointer items-center gap-3 border-b border-stone-200 px-4 py-2"><input type="checkbox" name="id" value={b.id} defaultChecked aria-label={`${b.bank} 고르기`} className="size-5 accent-orange-600" /><span className="min-w-0 flex-1"><strong className="block text-base">{b.bank}</strong><span className="block truncate text-xs text-stone-600">{formatDay(b.dated_on)}{b.note && ` · ${b.note}`}</span></span></label>
                <div className="h-64 bg-stone-50 p-2">{b.files?.mime === 'application/pdf' ? <iframe src={`${fileOf(b)}#toolbar=0&view=FitH`} title={`${b.bank} 통장사본 보기`} loading="lazy" className="size-full rounded-lg bg-white" />
                  // eslint-disable-next-line @next/next/no-img-element -- 로그인해야 열리는 파일이라 이미지 최적화를 쓰지 않는다.
                  : <img src={fileOf(b)} alt={`${b.bank} 통장사본`} className="size-full object-contain" />}</div>
                <div className="flex flex-wrap gap-2 border-t border-stone-200 px-4 py-2"><a href={fileOf(b)} target="_blank" className={secondaryButton}><ExternalLink aria-hidden className="size-4" />크게 열기</a><a href={`${fileOf(b)}?download`} className={secondaryButton}>내려받기</a><Link href={`${PATH}?bank=${encodeURIComponent(b.bank)}`} className={secondaryButton}><Upload aria-hidden className="size-4" />새로 바꾸기</Link></div>
              </li>))}</ul>
          </form>)}
        <div className="space-y-4">
          <section className={card} aria-label="통장사본 올리기"><h2 className="mb-4 font-semibold">통장사본 올리기</h2>
            <SaveForm key={`${bank}-${rows[0]?.id}-${rows.length}`} action={uploadPaper} submitLabel="올리기">
              <input type="hidden" name="kind" value={BANKBOOK.key} />
              <label className={label}><span>은행</span><input name="bank" required maxLength={50} list="banks" defaultValue={bank ?? ''} placeholder="고르거나 적기" className={input} /><datalist id="banks">{BANKS.map((b) => <option key={b} value={b} />)}</datalist></label>
              <label className={label}><span>{BANKBOOK.date}</span><input name="dated_on" type="date" required max={todayInSeoul()} defaultValue={todayInSeoul()} className={input} /></label>
              <label className={label}><span>메모</span><input name="note" maxLength={200} placeholder="예: 급여 나가는 통장" className={input} /></label>
              <MaskFileInput label="파일 (PDF 또는 사진, 20MB까지)" />
            </SaveForm>
            <p className="mt-3 text-xs text-stone-600">같은 은행에 통장이 둘이면 &lsquo;국민은행 급여&rsquo;처럼 이름을 다르게 적으세요. 통장에 도장이 찍혀 있으면 가리기로 함께 가릴 수 있습니다.</p></section>
          {rows.length > 0 && <section className={card} aria-label="올린 파일"><h2 className="mb-2 font-semibold">올린 파일 {rows.length}개</h2>
            <ul className="divide-y divide-stone-100 text-sm">{[...books, ...old].map((p) => <li key={p.id} className="flex items-center justify-between gap-3 py-2"><a href={fileOf(p)} target="_blank" className="min-w-0 flex-1 py-1 hover:underline">{p.bank}<span className="block text-xs text-stone-600">{formatDay(p.dated_on)}{old.includes(p) && ' · 예전 것'}</span></a><ConfirmButton action={deletePaper} id={p.id} label="삭제" question={`${p.bank} ${formatDay(p.dated_on)} 통장사본을 목록에서 삭제할까요?`} /></li>)}</ul></section>}
        </div>
      </div>
    </div>
  );
}
export default function BankbooksPage(props: { searchParams: Params }) { return <Loading><Books {...props} /></Loading>; }
