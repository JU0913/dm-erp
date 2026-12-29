import { ExternalLink, Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { sectionTitle } from '@/components/ui/board';
import { MaskFileInput } from '@/components/ui/mask-file';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Badge, Loading, SplitView } from '@/components/ui/split-view';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { CHECKED_ON, POSTING_TYPES, postingItem, type PostingItem } from '@/config/postings';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { customPostings, postingRows, wageOf, wageYear, type PostingRow, type PostingState } from '@/lib/postings';
import { createClient } from '@/lib/supabase/server';
import { workHref, type WorkRecord } from '@/lib/work';
import { readWork, readWorkFiles } from '@/lib/work-data';
import { savePosting, takeDown } from './actions';

export const metadata: Metadata = { title: '게시·비치 서류 | 디엠 ERP' };
type Params = Promise<{ item?: string; id?: string; new?: string }>;
const label = 'block space-y-1.5 text-sm font-medium';
const Need = () => <span className="text-red-700"> (필수)</span>;
const STATE: Record<PostingState, [string, string]> = { posted: ['게시함', 'bg-green-50 text-green-800'], due: ['바꿀 때', 'bg-red-50 text-red-800'], missing: ['아직', 'bg-red-50 text-red-800'], none: ['필요할 때', 'bg-stone-100 text-stone-600'] };

function PostForm({ item, today, again }: { item?: PostingItem; today: string; again: boolean }) {
  return (
    <SaveForm action={savePosting} submitLabel="붙인 기록 저장">
      {item ? <input type="hidden" name="item" value={item.key} /> : (
        <>
          <label className={label}><span>서류 이름<Need /></span><input name="title" required maxLength={200} placeholder="예: 연말 휴무 안내" className={input} /></label>
          <label className={label}><span>구분<Need /></span><select name="type" required defaultValue="기간 게시" className={input}>{POSTING_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
        </>
      )}
      <label className={label}><span>붙인 곳<Need /></span><input name="place" required maxLength={200} placeholder={item?.who === '고객' ? '예: 고객 대기실' : '예: 휴게실 게시판'} className={input} /></label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={label}><span>붙인 날<Need /></span><input name="on" type="date" required max={today} defaultValue={today} className={input} /></label>
        <label className={label}><span>바꾸거나 뗄 날</span><input name="due_on" type="date" className={input} /></label>
      </div>
      <p className="text-sm text-stone-500">바꾸거나 뗄 날을 적으면 할 일에 나옵니다.</p>
      <MaskFileInput label="서류 파일이나 붙인 사진 (있으면)" required={false} />
      {again && <label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="replace" defaultChecked className="size-4 accent-orange-600" />전에 붙인 것은 내린 것으로 바꾸기 (다른 곳에 하나 더 붙였으면 체크를 푸세요)</label>}
    </SaveForm>
  );
}

async function Posted({ record }: { record: WorkRecord }) {
  const files = await readWorkFiles(await createClient(), record.id);
  const file = files.at(-1);
  return (
    <li className="space-y-3 rounded-xl border border-stone-200 p-3.5 text-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p><strong>{record.data.place}</strong><span className="block text-stone-600">{typeof record.data.on === 'string' && `${formatDay(record.data.on)} 붙임`}{record.due_on && ` · ${formatDay(record.due_on)}까지`}</span></p>
        <div className="flex gap-2"><Link href={`${workHref(record)}&edit`} className={secondaryButton}>수정</Link><ConfirmButton action={takeDown} id={record.id} label="내림" tone="secondary" question="이 서류를 내렸다고 기록할까요?" /></div>
      </div>
      {file?.files ? (
        <div className="space-y-2">
          <a href={`/api/work-files/${file.id}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />크게 열기 · 인쇄</a>
          {file.files.mime === 'application/pdf' ? <iframe src={`/api/work-files/${file.id}#toolbar=0`} title={`${file.name} 보기`} loading="lazy" className="h-96 w-full rounded-xl border border-stone-200" />
            // 로그인한 사람만 볼 수 있는 주소라 next/image로 다시 만들 수 없다.
            // eslint-disable-next-line @next/next/no-img-element
            : <img src={`/api/work-files/${file.id}`} alt={file.name} className="w-full rounded-xl border border-stone-200" />}
        </div>
      ) : <p className="text-stone-500">올린 파일이 없습니다. <Link href={workHref(record)} className="text-orange-700 underline">파일 올리기</Link></p>}
    </li>
  );
}

function WagePrint({ year }: { year: number }) {
  if (wageOf(year)) return <a href={`/print/postings?y=${year}`} target="_blank" className={primaryButton}><Printer aria-hidden className="size-4" />{year}년 안내문 인쇄</a>;
  return (
    <form action="/print/postings" target="_blank" className="space-y-2"><input type="hidden" name="y" value={year} />
      <label className={label}><span>{year}년 최저임금(시간급, 원)</span><input name="w" required inputMode="numeric" pattern="[0-9]{4,6}" placeholder="고용노동부가 고시한 금액. 숫자만" className={input} /></label>
      <button className={primaryButton}><Printer aria-hidden className="size-4" />안내문 인쇄</button></form>
  );
}

function ItemDetail({ row, today }: { row: PostingRow; today: string }) {
  const { item, state, note, records } = row;
  const [name, tone] = STATE[state];
  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-bold">{item.label}</h2><p className="text-sm text-stone-600">{item.type} · {item.who}이 보는 곳</p></div><span className={`shrink-0 rounded-full px-3 py-1 text-sm font-medium ${tone}`}>{name}</span></div>
      <div className="space-y-2 rounded-xl bg-stone-50 px-4 py-3 text-sm"><p>{item.why}</p>{item.law && <p className="text-xs text-stone-600">{item.lawHref ? <a href={item.lawHref} target="_blank" rel="noreferrer" className="text-orange-700 underline">{item.law}</a> : item.law} · {CHECKED_ON} 확인</p>}</div>
      <section className="space-y-3 text-sm"><h3 className={sectionTitle}>준비하는 방법</h3><p>{item.how}</p>
        <div className="flex flex-wrap gap-2">
          {item.print === 'wage' && <WagePrint year={wageYear(today)} />}
          {item.print === 'contacts' && <Link href="/postings/contacts" className={primaryButton}>비상연락망 만들기 · 인쇄</Link>}
          {item.links?.map((l) => (l.href.startsWith('/') ? <Link key={l.href} href={l.href} className={secondaryButton}>{l.label}</Link> : <a key={l.href} href={l.href} target="_blank" rel="noreferrer" className={secondaryButton}>{l.label}<ExternalLink aria-hidden className="size-3.5" /></a>))}
        </div>
      </section>
      {item.key === 'msds' ? <p className="text-sm font-medium">{note}</p> : (
        <>
          {records.length > 0 && <section><h3 className={sectionTitle}>지금 붙어 있는 것</h3><ul className="space-y-3">{records.map((r) => <Posted key={r.id} record={r} />)}</ul></section>}
          <section><h3 className={sectionTitle}>{records.length ? '새로 붙였을 때' : '붙인 기록'}</h3><PostForm key={`${item.key}-${records.length}`} item={item} today={today} again={records.length > 0} /></section>
        </>
      )}
    </div>
  );
}

const rowClass = (on: boolean) => `flex min-h-14 items-center justify-between gap-3 px-4 py-2.5 text-sm ${on ? 'bg-orange-50' : 'hover:bg-stone-50'}`;
function Group({ title, sub, children }: { title: string; sub: string; children: React.ReactNode }) {
  return <section aria-label={title}><h2 className="mb-2 font-semibold">{title} <span className="text-sm font-normal text-stone-600">{sub}</span></h2><ul className="divide-y divide-stone-100 overflow-hidden rounded-2xl border border-stone-200 bg-white">{children}</ul></section>;
}

async function Postings({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const all = await readWork(await createClient());
  const rows = postingRows(all, today);
  const custom = customPostings(all);
  const chosen = postingItem(params.item) && rows.find((r) => r.item.key === params.item);
  const own = custom.find((r) => r.id === params.id);
  const left = rows.filter((r) => r.state === 'missing' || r.state === 'due').length;
  const line = (r: PostingRow) => (
    <li key={r.item.key}><Link href={`/postings?item=${r.item.key}`} aria-current={chosen === r ? 'true' : undefined} className={rowClass(chosen === r)}>
      <span className="min-w-0"><strong className="font-medium">{r.item.label}</strong><span className="block truncate text-xs text-stone-500">{r.item.who === '고객' ? '고객용 · ' : ''}{r.note}</span></span>
      <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ${STATE[r.state][1]}`}>{STATE[r.state][0]}</span></Link></li>
  );
  const detail = params.new !== undefined ? <div className="space-y-4"><h2 className="text-lg font-bold">다른 게시물 기록</h2><PostForm today={today} again={false} /></div>
    : chosen ? <ItemDetail key={chosen.item.key} row={chosen} today={today} />
      : own && <div className="space-y-4"><div className="flex items-start justify-between gap-3"><h2 className="text-lg font-bold">{own.title}</h2><Badge>{String(own.data.type ?? '')}</Badge></div><ul><Posted record={own} /></ul></div>;
  return (
    <SplitView title="게시·비치 서류" description={left ? `꼭 붙여야 하는데 기록이 없는 서류가 ${left}개 있습니다.` : '꼭 붙여야 하는 서류를 모두 붙였습니다.'} backHref="/postings" detail={detail}
      actions={<Link href="/postings?new" className={primaryButton}>다른 게시물 기록</Link>}
      list={
        <div className="space-y-5">
          <Group title="항상 게시·비치" sub="늘 볼 수 있어야 하는 것">{rows.filter((r) => r.item.type === '항상 게시').map(line)}</Group>
          <Group title="기간·때에 맞춰 게시" sub="해마다 바꾸거나 일이 있을 때">{rows.filter((r) => r.item.type === '기간 게시').map(line)}</Group>
          <Group title="회사에서 따로 붙인 것" sub={`${custom.length}건`}>
            {custom.map((r) => <li key={r.id}><Link href={`/postings?id=${r.id}`} aria-current={own === r ? 'true' : undefined} className={rowClass(own === r)}><span className="min-w-0"><strong className="font-medium">{r.title}</strong><span className="block truncate text-xs text-stone-500">{r.data.place}{r.due_on && ` · ${formatDay(r.due_on)}까지`}</span></span><Badge>{String(r.data.type ?? '')}</Badge></Link></li>)}
            {!custom.length && <li className="px-4 py-4 text-sm text-stone-600">휴무 안내 같은 공지를 붙이면 오른쪽 위 단추로 기록하세요.</li>}
          </Group>
          <p className="text-xs text-stone-500">{CHECKED_ON}에 확인한 대표적인 서류입니다. 시설이나 업종에 따라 더 있을 수 있으니 점검을 받을 때 함께 확인하세요.</p>
        </div>
      } />
  );
}
export default function PostingsPage(props: { searchParams: Params }) { return <Loading><Postings {...props} /></Loading>; }
