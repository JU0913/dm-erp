import { Paperclip } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Empty, PageHead, Panel, th } from '@/components/ui/board';
import { Badge, Loading } from '@/components/ui/split-view';
import { card, fitPage, primaryButton, secondaryButton } from '@/components/ui/styles';
import { CARE_PATH, CARE_TYPES } from '@/config/cars';
import { requireUser } from '@/lib/auth';
import { careOf, careType, carName, isCareType, isCompanyCar, plate } from '@/lib/cars';
import { isDate } from '@/lib/company';
import { shortDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { dday } from '@/lib/tasks';
import { won, workHref } from '@/lib/work';
import { readFileNames, readWork } from '@/lib/work-data';
import { CareForm } from './form';

export const metadata: Metadata = { title: '법인차량 관리 | 디엠 ERP' };
type Params = Promise<{ v?: string; k?: string; title?: string; next?: string }>;
const left = (day: string, today: string) => dday({ ref: '', title: '', risk: '보통', from: null, by: day, due: day }, today);

async function Care({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const supabase = await createClient();
  const [records, files] = await Promise.all([readWork(supabase), readFileNames(supabase)]);
  const cars = records.filter((r) => isCompanyCar(r) && r.status !== '종료').sort((a, b) => a.title.localeCompare(b.title));
  if (!cars.length) return <div><PageHead title="법인차량 관리" /><section className={`${card} space-y-3 text-sm`}><p>회사 차량이 아직 없습니다. 차량 목록에 구분을 &lsquo;회사 차량&rsquo;으로 등록하면 여기에 나옵니다.</p><Link href="/work/vehicles?new" className={primaryButton}>회사 차량 등록</Link></section></div>;
  const car = cars.find((c) => c.id === params.v) ?? cars[0];
  const mine = careOf(records, car.id);
  const kind = isCareType(params.k ?? '') ? params.k : undefined;
  const list = mine.done.filter((r) => !kind || r.data.type === kind);
  const year = today.slice(0, 4);
  const spent = mine.done.filter((r) => r.done_on!.startsWith(year)).reduce((n, r) => n + (typeof r.data.amount === 'number' ? r.data.amount : 0), 0);
  const withFile = new Set(files.map((f) => f.record_id));
  const start = careType(params.title ?? '') ?? '오일 교환';
  const chip = (on: boolean) => `inline-flex min-h-8 items-center rounded-full border px-2.5 text-xs ${on ? 'border-orange-600 bg-orange-50 font-medium text-orange-800' : 'border-stone-300 hover:bg-stone-50'}`;
  const href = (k?: string) => `${CARE_PATH}?v=${car.id}${k ? `&k=${encodeURIComponent(k)}` : ''}`;
  return (
    <div className={fitPage}>
      <PageHead title="법인차량 관리" sub={`${cars.length}대`} actions={<Link href="/work/vehicles?new" className={secondaryButton}>차량 등록</Link>} />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[20rem_minmax(0,1fr)] fit:min-h-0 fit:flex-1 fit:grid-rows-[minmax(0,1fr)] fit:gap-3">
        <Panel title="차량" note="고르면 오른쪽에 내역이 나옵니다">
          <ul className="thin-scroll space-y-2 p-3 fit:h-full fit:overflow-y-auto">{cars.map((c) => {
            const care = careOf(records, c.id);
            const insured = care.next('보험 가입·갱신')?.due_on ?? c.due_on;
            const oil = care.last('오일 교환');
            const soon = care.plan.filter((p) => p.data.type !== '보험 가입·갱신')[0];
            return (
              <li key={c.id}><Link href={`${CARE_PATH}?v=${c.id}`} scroll={false} aria-current={c.id === car.id ? 'true' : undefined} className={`block rounded-xl border p-3 text-sm ${c.id === car.id ? 'border-orange-600 bg-orange-50' : 'border-stone-200 hover:border-orange-300'}`}>
                <span className="flex items-baseline justify-between gap-2"><strong className="truncate">{c.title}</strong><span className="shrink-0 text-xs text-stone-600">{plate(c) || '번호 없음'}</span></span>
                <span className="mt-1.5 grid grid-cols-[5rem_minmax(0,1fr)] gap-y-1 text-xs text-stone-600">
                  <span>보험 만기</span><span className="flex items-center gap-2">{insured ? <>{insured}<Badge>{left(insured, today)}</Badge></> : <span className="text-orange-800">적지 않음</span>}</span>
                  <span>오일 교환</span><span>{oil ? `${oil.done_on}${typeof oil.data.km === 'number' ? ` · ${oil.data.km.toLocaleString('ko-KR')}km` : ''}` : '기록 없음'}</span>
                  {soon && <><span>다음 예정</span><span className="truncate">{shortDay(soon.due_on!)} {String(soon.data.type)}</span></>}
                </span></Link></li>
            );
          })}</ul>
        </Panel>
        <div className="flex min-h-0 min-w-0 flex-col gap-4 fit:gap-3">
          <details key={`${car.id}-${mine.done.length}-${mine.plan.length}`} open={!mine.done.length || Boolean(params.next || params.title)} className="shrink-0 rounded-2xl border border-stone-200 bg-white"><summary className="flex min-h-11 cursor-pointer items-center px-4 font-semibold text-orange-800">+ {carName(car)} 내역 적기</summary>
            <div className="border-t border-stone-100 p-4"><CareForm car={car.id} today={today} type={start} title={params.title?.slice(0, 150) ?? ''} next={isDate(params.next ?? '') ? params.next! : ''} /></div></details>
          {mine.plan.length > 0 && <Panel title="다음 예정" className="shrink-0 fit:shrink-0"><ul className="divide-y divide-stone-100">{mine.plan.map((p) => <li key={p.id}><Link href={workHref(p)} className="flex min-h-10 items-center gap-3 px-4 text-sm hover:bg-orange-50"><span className="min-w-0 flex-1 truncate">{p.title}</span><span className="text-xs text-stone-600">{p.due_on}</span><Badge>{left(p.due_on!, today)}</Badge></Link></li>)}</ul></Panel>}
          <Panel title="관리 내역" note={`${list.length}건 · ${year}년 쓴 돈 ${won(spent)}`} className="min-h-0 fit:min-h-32 fit:flex-1">
            <div className="fit:flex fit:h-full fit:flex-col">
              <nav aria-label="구분" className="flex shrink-0 flex-wrap gap-1.5 px-4 py-2"><Link href={href()} scroll={false} className={chip(!kind)}>전체</Link>{CARE_TYPES.map((t) => <Link key={t} href={href(t)} scroll={false} className={chip(kind === t)}>{t}</Link>)}</nav>
              {list.length ? <div className="thin-scroll overflow-x-auto fit:min-h-0 fit:flex-1 fit:overflow-y-auto"><table className="w-full min-w-[36rem] text-sm"><thead className="sticky top-0 bg-stone-50"><tr><th className={th}>한 날</th><th className={th}>구분</th><th className={th}>내용</th><th className={th}>업체·보험사</th><th className={`${th} text-right`}>주행거리</th><th className={`${th} text-right`}>금액</th></tr></thead>
                <tbody className="divide-y divide-stone-100">{list.map((r) => <tr key={r.id} className="hover:bg-orange-50"><td className="whitespace-nowrap px-3 tabular-nums text-stone-600">{r.done_on}</td><td className="whitespace-nowrap px-3 text-stone-600">{String(r.data.type)}</td>
                  <td className="p-0"><Link href={workHref(r)} className="flex min-h-10 items-center gap-1.5 px-3 font-medium">{r.title.split(' · ')[0]}{withFile.has(r.id) && <Paperclip aria-label="파일 있음" className="size-3.5 shrink-0 text-stone-400" />}</Link></td>
                  <td className="px-3 text-stone-600">{r.data.partner ?? '-'}</td><td className="whitespace-nowrap px-3 text-right tabular-nums">{typeof r.data.km === 'number' ? `${r.data.km.toLocaleString('ko-KR')}km` : '-'}</td><td className="whitespace-nowrap px-3 text-right tabular-nums">{typeof r.data.amount === 'number' ? won(r.data.amount) : '-'}</td></tr>)}</tbody></table></div>
                : <Empty>{mine.done.length ? '이 구분의 내역이 없습니다.' : '아직 적은 내역이 없습니다. 위에서 적거나 영수증을 끌어다 놓으세요.'}</Empty>}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
export default function CarePage(props: { searchParams: Params }) { return <Loading><Care {...props} /></Loading>; }
