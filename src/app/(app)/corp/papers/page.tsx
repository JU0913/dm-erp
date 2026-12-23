import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { CORP_PAPER_COLUMNS, CORP_PAPERS, findCorpPaper, type CorpPaper } from '@/lib/corp-papers';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { deletePaper, uploadPaper } from './actions';

export const metadata: Metadata = { title: '정관·법인서류 | 디엠 ERP' };
const PATH = '/corp/papers';
type Params = Promise<{ kind?: string; id?: string }>;

async function Papers({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const kind = findCorpPaper(params.kind) ?? CORP_PAPERS[0];
  const { data, error } = await (await createClient()).from('corp_papers').select(CORP_PAPER_COLUMNS).is('deleted_at', null).order('dated_on', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw new Error('법인서류를 읽지 못했습니다.');
  const papers = data as unknown as CorpPaper[];
  const mine = papers.filter((p) => p.kind === kind.key);
  const shown = mine.find((p) => p.id === params.id) ?? mine[0];
  const file = shown && `${PATH}/${shown.id}/file`;
  const label = 'block space-y-1.5 text-sm font-medium';
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold">정관·법인서류</h1>
      <p className="mt-1 text-sm text-stone-600">최신 서류가 바로 보입니다. 새로 바뀌면 다시 올리세요. 예전 서류도 남습니다.</p>
      <nav aria-label="서류 종류" className="mb-6 mt-4 flex gap-1 overflow-x-auto border-b border-stone-200">
        {CORP_PAPERS.map((k) => (
          <Link key={k.key} href={`${PATH}?kind=${k.key}`} aria-current={k.key === kind.key ? 'page' : undefined}
            className={`inline-flex min-h-11 shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium ${k.key === kind.key ? 'border-orange-600 text-orange-700' : 'border-transparent text-stone-600 hover:text-stone-900'}`}>
            {k.label}{!papers.some((p) => p.kind === k.key) && <span className="ml-1.5 text-xs font-normal text-stone-500">없음</span>}
          </Link>
        ))}
      </nav>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        {shown ? (
          <section aria-label={kind.label} className={card}>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold">{kind.label}{shown !== mine[0] && ' (예전 것)'}</h2>
                <p className="text-sm text-stone-600">{formatDay(shown.dated_on)}{shown.note && ` · ${shown.note}`}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <a href={file} target="_blank" className={primaryButton}>크게 열기 · 인쇄</a>
                <a href={`${file}?download`} className={secondaryButton}>내려받기</a>
              </div>
            </div>
            {shown.files?.mime === 'application/pdf'
              ? <iframe src={file} title={`${kind.label} 보기`} className="h-[75vh] w-full rounded-xl border border-stone-200" />
              // eslint-disable-next-line @next/next/no-img-element -- 로그인해야 열리는 파일이라 이미지 최적화를 쓰지 않는다.
              : <img src={file} alt={kind.label} className="w-full rounded-xl border border-stone-200" />}
          </section>
        ) : <p className="rounded-2xl border border-dashed border-stone-300 p-10 text-center text-sm text-stone-600">아직 올린 {kind.label}이(가) 없습니다. 파일을 올리면 여기에 바로 보입니다.</p>}
        <div className="space-y-6">
          <section className={card}>
            <h2 className="mb-4 font-semibold">{kind.label} {mine.length ? '새로 올리기' : '올리기'}</h2>
            <SaveForm key={kind.key} action={uploadPaper} submitLabel="올리기">
              <input type="hidden" name="kind" value={kind.key} />
              <label className={label}><span>파일 (PDF 또는 사진, 20MB까지)</span>
                <input name="file" type="file" required accept=".pdf,.png,.jpg,.jpeg,.webp" className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-stone-100 file:px-4 file:font-medium" />
              </label>
              <label className={label}><span>{kind.date}</span><input name="dated_on" type="date" required max={todayInSeoul()} className={input} /></label>
              <label className={label}><span>메모</span><input name="note" maxLength={200} placeholder={kind.key === 'articles' ? '예: 사업 목적 추가' : undefined} className={input} /></label>
              <label className="flex items-start gap-2 text-sm"><input type="checkbox" name="masked" className="mt-0.5 size-5 shrink-0 accent-orange-600" />주민등록번호가 보이지 않습니다. 보이면 가린 파일을 올립니다.</label>
            </SaveForm>
          </section>
          {mine.length > 0 && (
            <section className={card}>
              <h2 className="mb-2 font-semibold">올린 서류 {mine.length}개</h2>
              <ul className="divide-y divide-stone-100 text-sm">
                {mine.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <Link href={`${PATH}?kind=${kind.key}&id=${p.id}`} aria-current={p.id === shown?.id ? 'true' : undefined} className={`min-h-11 flex-1 py-1 ${p.id === shown?.id ? 'font-semibold text-orange-700' : 'hover:underline'}`}>{formatDay(p.dated_on)}{p.note && <span className="block font-normal text-stone-500">{p.note}</span>}</Link>
                    <ConfirmButton action={deletePaper} id={p.id} label="삭제" question={`${formatDay(p.dated_on)} ${kind.label}을(를) 목록에서 삭제할까요?`} />
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CorpPapersPage(props: { searchParams: Params }) {
  return <Loading><Papers {...props} /></Loading>;
}
