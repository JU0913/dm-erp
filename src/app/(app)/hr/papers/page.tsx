import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DriveLinks } from '@/components/drive-links';
import { NoAccess } from '@/components/no-access';
import { Empty, Metrics, PageHead, td, th } from '@/components/ui/board';
import { Badge, Loading } from '@/components/ui/split-view';
import { card, fitPage, primaryButton, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { addDays } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { contractState, readContracts } from '@/lib/hr-data';
import { leavingHref } from '@/lib/leaving';
import { createClient } from '@/lib/supabase/server';
import { readLeaving } from '@/lib/task-data';

export const metadata: Metadata = { title: '입사·퇴사·근로계약 | 디엠 ERP' };
const PATH = '/hr/papers';
type Params = Promise<{ f?: string }>;

async function Papers({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { f = '' } = await searchParams;
  const today = todayInSeoul();
  const supabase = await createClient();
  const rows = await readContracts(supabase);
  const head = <PageHead title="입사·퇴사·근로계약" sub="직원을 누르면 근로계약서와 사직서를 적고 고칠 수 있습니다." actions={<><DriveLinks spot="contract" /><a href="/print/resignation" target="_blank" className={secondaryButton}>사직서 양식</a><Link href="/hr/employees?mode=new" className={primaryButton}><Plus aria-hidden className="size-4" />입사 등록</Link></>} />;
  if (!rows) return <div className={fitPage}>{head}<p className={`${card} text-sm`}>근로계약서와 사직서는 따로 지정받은 사람만 볼 수 있습니다. <Link href="/settings/users" className="font-medium text-orange-700 underline">사용자·권한</Link>에서 &lsquo;볼 수 있게 하기&rsquo;를 누르세요.</p></div>;
  const views = rows.map((r) => ({ ...r, state: contractState(r, today) }));
  const working = views.filter((v) => !v.employee.left_on || v.employee.left_on >= today);
  const lists: Record<string, typeof views> = {
    '': working, none: working.filter((v) => v.state === '계약서 없음'), copy: working.filter((v) => v.state === '교부 전'), end: working.filter((v) => v.contract?.end_on && v.contract.end_on <= addDays(today, 60)),
    new: working.filter((v) => v.employee.hired_on.slice(0, 7) === today.slice(0, 7)), left: views.filter((v) => v.employee.left_on),
  };
  const shown = lists[f] ?? working;
  const leaving = await readLeaving(supabase, rows.map((r) => r.employee));
  const pending = rows.flatMap(({ employee: e }) => { const left = (leaving.get(e.id) ?? []).filter((s) => !s.done); return left.length ? [{ e, left }] : []; });
  return (
    <div className={fitPage}>
      {head}
      <Metrics label="근로계약 현황" items={[
        { label: '재직', value: working.length, unit: '명', href: PATH }, { label: '계약서 없음', value: lists.none.length, unit: '명', href: `${PATH}?f=none`, alert: true },
        { label: '1부 교부 전', value: lists.copy.length, unit: '명', href: `${PATH}?f=copy`, alert: true }, { label: '60일 안 계약 만료', value: lists.end.length, unit: '명', href: `${PATH}?f=end` },
        { label: '이번 달 입사', value: lists.new.length, unit: '명', href: `${PATH}?f=new` }, { label: '퇴사', value: lists.left.length, unit: '명', href: `${PATH}?f=left` },
      ]} />
      {pending.length > 0 && (
        <section aria-label="남은 입사·퇴사 처리" className="mb-3 shrink-0 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          <h2 className="font-semibold">입사·퇴사 처리가 남았습니다</h2>
          <ul className="mt-1">{pending.map(({ e, left }) => <li key={e.id}><Link href={leavingHref(e.id)} className="inline-flex min-h-8 flex-wrap items-center gap-x-2 hover:underline"><strong className="font-medium">{e.name}</strong><span>{left.some((s) => s.key.startsWith('leaving:')) ? `${e.left_on} 퇴직` : `${e.hired_on} 입사`}</span><span>{left.map((s) => `${s.label}(${s.by}까지)`).join(', ')}</span></Link></li>)}</ul>
        </section>
      )}
      <section aria-label="근로계약 목록" className="overflow-hidden rounded-2xl border border-stone-200 bg-white fit:min-h-0 fit:flex-1 fit:overflow-y-auto">
        {shown.length === 0 ? <Empty>해당하는 직원이 없습니다.</Empty> : (
          <table className="w-full table-fixed text-sm">
            <thead className="bg-stone-50"><tr><th className={th}>이름</th><th className={`${th} w-28`}>입사일</th><th className={`${th} hidden w-44 md:table-cell`}>계약 종류</th><th className={`${th} hidden w-28 md:table-cell`}>계약 만료</th><th className={`${th} hidden w-28 sm:table-cell`}>퇴직일</th><th className={`${th} hidden lg:table-cell`}>보관 위치</th><th className={`${th} w-28`}>계약서</th></tr></thead>
            <tbody className="divide-y divide-stone-100">
              {shown.map(({ employee: e, contract, resign, state }) => (
                <tr key={e.id} className="hover:bg-orange-50">
                  <td className="align-middle"><Link href={`/hr/employees?id=${e.id}&tab=papers`} className="block truncate px-3 py-2.5 font-medium">{e.name}<span className="ml-2 font-normal text-stone-500">{e.position}</span>{e.left_on && <span className="ml-2 text-xs font-medium text-orange-800">{e.left_on < today ? '퇴사' : '퇴사 예정'}</span>}</Link></td>
                  <td className={`${td} tabular-nums`}>{e.hired_on}</td><td className={`${td} hidden truncate md:table-cell`}>{contract?.contract_type}</td><td className={`${td} hidden tabular-nums md:table-cell`}>{contract?.end_on ?? '-'}</td>
                  <td className={`${td} hidden tabular-nums sm:table-cell`}>{e.left_on ?? '-'}</td><td className={`${td} hidden truncate text-stone-600 lg:table-cell`}>{(e.left_on ? resign?.place : undefined) || contract?.place}</td><td className={td}><Badge>{state}</Badge></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
export default function HrPapersPage(props: { searchParams: Params }) { return <Loading><Papers {...props} /></Loading>; }
