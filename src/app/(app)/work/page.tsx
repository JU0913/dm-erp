import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Empty, PageHead, td, th } from '@/components/ui/board';
import { Badge, Loading } from '@/components/ui/split-view';
import { fitPage, input, secondaryButton } from '@/components/ui/styles';
import { menuGroups, registerScreen } from '@/config/menu';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { byUrgency, inState, isState, matchesText, needsAction, STATES, workHref, workState } from '@/lib/work';
import { readWork } from '@/lib/work-data';

export const metadata: Metadata = { title: '관리대장 모아 보기 | 디엠 ERP' };
type Params = Promise<{ dept?: string; state?: string; q?: string }>;

async function AllWork({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const all = await readWork(await createClient());
  const state = isState(params.state) ? params.state : undefined;
  const dept = menuGroups.find((g) => g.id === params.dept)?.id;
  const q = (params.q ?? '').trim();
  const shown = all.filter((r) => inState(r, state, today, all) && (!dept || registerScreen(r.menu)?.group?.id === dept) && matchesText(r, q)).sort(byUrgency);
  return (
    <div className={fitPage}>
      <PageHead title="관리대장 모아 보기" sub={`${shown.length}건`} />
      <section aria-label="관리대장" className="overflow-hidden rounded-2xl border border-stone-200 bg-white fit:min-h-0 fit:flex-1 fit:overflow-y-auto">
        <form key={`${q}${dept}${state}`} className="flex flex-wrap gap-2 border-b border-stone-200 p-3">
          <input name="q" defaultValue={q} aria-label="검색" placeholder="이름, 내용 검색" className={`${input} basis-40 sm:flex-1`} />
          <select name="dept" defaultValue={dept ?? ''} aria-label="대분류" className={`${input} !w-auto flex-1 sm:flex-none`}><option value="">전체 분류</option>{menuGroups.map((g) => <option key={g.id} value={g.id}>{g.label}</option>)}</select>
          <select name="state" defaultValue={state ?? ''} aria-label="상태" className={`${input} !w-auto flex-1 sm:flex-none`}><option value="">전체 상태</option>{Object.entries(STATES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <button className={secondaryButton}>찾기</button>
        </form>
        {shown.length === 0 ? <Empty>조건에 맞는 기록이 없습니다.</Empty> : (
          <table className="w-full table-fixed text-sm">
            <thead className="bg-stone-50"><tr><th className={th}>이름</th><th className={`${th} hidden w-48 sm:table-cell`}>메뉴</th><th className={`${th} hidden w-40 md:table-cell`}>서류</th><th className={`${th} hidden w-28 sm:table-cell`}>기한</th><th className={`${th} w-24`}>상태</th></tr></thead>
            <tbody className="divide-y divide-stone-100">
              {shown.slice(0, 300).map((r) => (
                <tr key={r.id} className="hover:bg-orange-50">
                  <td className="align-middle"><Link href={workHref(r)} className="block px-3 py-2.5 font-medium"><span className="block truncate">{r.title}</span>{r.due_on && <span className="block text-xs font-normal tabular-nums text-stone-500 sm:hidden">{r.due_on}까지</span>}</Link></td>
                  <td className={`${td} hidden truncate text-stone-600 sm:table-cell`}>{registerScreen(r.menu)?.label}</td>
                  <td className={`${td} hidden truncate text-stone-600 md:table-cell`}>{r.paper === '필요 없음' ? '' : r.paper_place || r.paper}</td>
                  <td className={`${td} hidden whitespace-nowrap tabular-nums text-stone-600 sm:table-cell`}>{r.due_on ?? '-'}</td>
                  <td className={td}><Badge>{needsAction(r, all) ? '조치 필요' : workState(r, today)}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {shown.length > 300 && <p className="border-t border-stone-100 px-4 py-3 text-sm text-stone-600">300건까지만 보입니다. 검색어나 분류로 좁혀 주세요.</p>}
      </section>
    </div>
  );
}
export default function AllWorkPage(props: { searchParams: Params }) { return <Loading><AllWork {...props} /></Loading>; }
