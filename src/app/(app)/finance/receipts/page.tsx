import { Download, Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { IntakeBox } from '@/components/intake-box';
import { NoAccess } from '@/components/no-access';
import { Empty, PageHead, Panel, th } from '@/components/ui/board';
import { Loading } from '@/components/ui/split-view';
import { fitPage, input, secondaryButton } from '@/components/ui/styles';
import { findRegister, type RegisterKey } from '@/config/registers';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';
import { dayOf, won, workHref } from '@/lib/work';
import { readFilesOf } from '@/lib/work-data';

export const metadata: Metadata = { title: '납부 영수증·증빙 | 디엠 ERP' };
type Params = Promise<{ id?: string; y?: string; k?: string; q?: string }>;
const PATH = '/finance/receipts';
/** 임원보수처럼 지정받아야 보는 메뉴는 넣지 않는다. */
const MENUS: RegisterKey[] = ['taxes', 'insurance', 'expenses', 'sales', 'fixed-costs', 'loans', 'cards', 'closing', 'car-care'];
const TAX = ['원천세', '지방소득세', '부가가치세', '법인세'];

async function Receipts({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const all = (await readFilesOf(await createClient(), MENUS)).map(({ file, record }) => {
    const label = findRegister(record.menu)!.label;
    return { id: file.id, name: file.name, pdf: file.files?.mime === 'application/pdf', record, day: dayOf(record), kind: record.menu === 'taxes' && TAX.includes(String(record.data.type)) ? String(record.data.type) : label, amount: typeof record.data.amount === 'number' ? record.data.amount : null, period: String(record.data.period ?? '') };
  }).sort((a, b) => b.day.localeCompare(a.day) || a.name.localeCompare(b.name));
  const years = [...new Set(all.map((r) => r.day.slice(0, 4)))].sort().reverse();
  const kinds = [...new Set(all.map((r) => r.kind))].sort((a, b) => (TAX.indexOf(a) + 9) % 9 - (TAX.indexOf(b) + 9) % 9 || a.localeCompare(b));
  const words = (params.q ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  const list = all.filter((r) => (!params.y || r.day.startsWith(params.y)) && (!params.k || r.kind === params.k) && words.every((w) => `${r.record.title} ${r.name} ${r.kind} ${r.period} ${r.amount ?? ''} ${r.amount?.toLocaleString('ko-KR') ?? ''}`.toLowerCase().includes(w)));
  const chosen = list.find((r) => r.id === params.id) ?? list[0];
  const href = (next: Record<string, string | undefined>) => { const q = new URLSearchParams(Object.entries({ y: params.y, k: params.k, q: params.q, ...next }).filter((e): e is [string, string] => Boolean(e[1]))); return `${PATH}${q.size ? `?${q}` : ''}`; };
  const chip = (on: boolean) => `inline-flex min-h-9 items-center rounded-full border px-3 text-sm ${on ? 'border-orange-600 bg-orange-50 font-medium text-orange-800' : 'border-stone-300 bg-white hover:bg-stone-50'}`;
  const src = chosen && `/api/work-files/${chosen.id}`;
  return (
    <div className={fitPage}>
      <PageHead title="납부 영수증·증빙" sub={`${list.length}건`} actions={<form action={PATH} className="flex gap-2">{params.y && <input type="hidden" name="y" value={params.y} />}{params.k && <input type="hidden" name="k" value={params.k} />}<input name="q" type="search" defaultValue={params.q} aria-label="영수증 검색" placeholder="이름, 귀속월, 금액" className={`${input} !w-52`} /><button className={secondaryButton}>찾기</button></form>} />
      <div className="mb-3 flex shrink-0 flex-wrap items-center gap-x-5 gap-y-2">
        <nav aria-label="연도" className="flex flex-wrap gap-2"><Link href={href({ y: undefined })} className={chip(!params.y)}>모든 해</Link>{years.map((y) => <Link key={y} href={href({ y })} className={chip(params.y === y)}>{y}년</Link>)}</nav>
        <nav aria-label="종류" className="flex flex-wrap gap-2"><Link href={href({ k: undefined })} className={chip(!params.k)}>모든 종류</Link>{kinds.map((k) => <Link key={k} href={href({ k })} className={chip(params.k === k)}>{k}</Link>)}</nav>
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] fit:min-h-0 fit:flex-1 fit:grid-rows-[minmax(0,1fr)] fit:gap-3">
        <div className="flex min-h-0 min-w-0 flex-col gap-3">
          <IntakeBox small title="영수증을 끌어다 놓으세요">여러 장도 됩니다. 읽어서 알맞은 업무에 넣습니다.</IntakeBox>
          <Panel title="보관한 서류" note="최근 낸 순서" className="min-h-0 fit:flex-1">
            {list.length ? (
              <div className="thin-scroll fit:h-full fit:overflow-y-auto"><table className="w-full table-fixed text-sm">
                <thead className="sticky top-0 bg-stone-50"><tr><th className={`${th} w-28`}>낸 날</th><th className={th}>내용</th><th className={`${th} hidden w-28 sm:table-cell`}>종류</th><th className={`${th} w-28 text-right`}>금액</th></tr></thead>
                <tbody className="divide-y divide-stone-100">{list.map((r) => (
                  <tr key={r.id} className={r.id === chosen?.id ? 'bg-orange-50' : 'hover:bg-stone-50'}>
                    <td className="whitespace-nowrap px-3 tabular-nums text-stone-600">{r.day}</td>
                    <td className="p-0"><Link href={href({ id: r.id })} scroll={false} aria-current={r.id === chosen?.id ? 'true' : undefined} title={r.name} className="block truncate px-3 py-2.5 font-medium">{r.record.title}</Link></td>
                    <td className="hidden truncate px-3 text-stone-600 sm:table-cell">{r.kind}</td>
                    <td className="whitespace-nowrap px-3 text-right tabular-nums">{r.amount === null ? '-' : won(r.amount)}</td>
                  </tr>))}</tbody>
              </table></div>
            ) : <Empty>{all.length ? '찾는 서류가 없습니다.' : '아직 보관한 영수증이 없습니다. 영수증을 이 화면에 끌어다 놓아 보세요.'}</Empty>}
          </Panel>
        </div>
        <Panel title={chosen ? chosen.record.title : '보기'} note={chosen && `${chosen.kind}${chosen.period ? ` · ${chosen.period}` : ''} · ${formatDay(chosen.day)}`} aside={chosen && <div className="flex shrink-0 gap-3 text-xs font-medium"><a href={src} target="_blank" className="inline-flex min-h-9 items-center gap-1 text-orange-700 hover:underline"><Printer aria-hidden className="size-3.5" />크게 열기·인쇄</a><a href={`${src}?download`} className="inline-flex min-h-9 items-center gap-1 text-stone-600 hover:underline"><Download aria-hidden className="size-3.5" />내려받기</a><Link href={workHref(chosen.record)} className="inline-flex min-h-9 items-center text-stone-600 hover:underline">기록 보기</Link></div>}>
          {chosen ? (chosen.pdf ? <iframe key={chosen.id} src={`${src}#toolbar=0&view=FitH`} title={`${chosen.name} 보기`} className="h-[70vh] w-full fit:h-full" />
            // 로그인한 사람만 볼 수 있는 주소라 next/image로 다시 만들 수 없다.
            : <div className="thin-scroll h-full overflow-auto bg-stone-100 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={chosen.id} src={src} alt={`${chosen.record.title} 스캔본`} className="mx-auto max-w-full" /></div>) : <Empty>왼쪽에서 고르면 스캔본이 여기에 보입니다.</Empty>}
        </Panel>
      </div>
    </div>
  );
}
export default function ReceiptsPage(props: { searchParams: Params }) { return <Loading><Receipts {...props} /></Loading>; }
