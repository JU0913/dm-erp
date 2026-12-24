import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { DriveLinks } from '@/components/drive-links';
import { Empty, Metrics, PageHead, td, th } from '@/components/ui/board';
import { Badge, Loading } from '@/components/ui/split-view';
import { card, fitPage } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { readPayList } from '@/lib/hr-data';
import { createClient } from '@/lib/supabase/server';
import { settleBy } from '@/lib/papers';
import { won } from '@/lib/work';

export const metadata: Metadata = { title: '급여·수당·퇴직금 | 디엠 ERP' };
const PATH = '/hr/pay';
type Params = Promise<{ f?: string }>;

async function PayList({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { f = '' } = await searchParams;
  const today = todayInSeoul();
  const rows = await readPayList(await createClient(), today);
  const head = <PageHead title="급여·수당·퇴직금" sub="직원을 누르면 급여, 계좌, 퇴직금을 적을 수 있습니다. 급여 계산은 하지 않습니다." actions={<DriveLinks spot="pay" />} />;
  if (!rows) return <div className={fitPage}>{head}<p className={`${card} text-sm`}>급여와 퇴직금은 따로 지정받은 사람만 볼 수 있습니다. <Link href="/settings/users" className="font-medium text-orange-700 underline">사용자·권한</Link>에서 &lsquo;볼 수 있게 하기&rsquo;를 누르세요.</p></div>;
  const working = rows.filter((r) => !r.employee.left_on || r.employee.left_on >= today);
  const lists: Record<string, typeof rows> = {
    '': working, none: working.filter((r) => !r.pay), account: working.filter((r) => !r.hasAccount),
    wait: rows.filter((r) => r.employee.left_on && r.employee.left_on < today && r.severance !== '정산 완료' && r.severance !== '해당 없음'),
  };
  const shown = lists[f] ?? working;
  const total = (r: (typeof rows)[number]) => (r.pay ? r.pay.base_pay + r.pay.fixed_overtime_pay + r.pay.other_allowance : 0);
  return (
    <div className={fitPage}>
      {head}
      <Metrics label="급여 현황" items={[
        { label: '재직', value: working.length, unit: '명', href: PATH }, { label: '한 달 급여 합계', value: working.reduce((a, r) => a + total(r), 0), unit: '원', note: '등록한 기본급·수당의 합', href: PATH },
        { label: '급여 미등록', value: lists.none.length, unit: '명', href: `${PATH}?f=none`, alert: true }, { label: '계좌 미등록', value: lists.account.length, unit: '명', href: `${PATH}?f=account` }, { label: '퇴직금 정산 전', value: lists.wait.length, unit: '명', href: `${PATH}?f=wait`, alert: true },
      ]} />
      <section aria-label="급여 목록" className="overflow-hidden rounded-2xl border border-stone-200 bg-white fit:min-h-0 fit:flex-1 fit:overflow-y-auto">
        {shown.length === 0 ? <Empty>해당하는 직원이 없습니다.</Empty> : (
          <table className="w-full table-fixed text-sm">
            <thead className="bg-stone-50"><tr><th className={th}>이름</th><th className={`${th} hidden text-right md:table-cell`}>기본급</th><th className={`${th} hidden text-right md:table-cell`}>고정연장수당</th><th className={`${th} hidden text-right lg:table-cell`}>기타수당</th><th className={`${th} text-right`}>월 합계</th><th className={`${th} hidden w-24 sm:table-cell`}>계좌</th><th className={`${th} w-28`}>퇴직금</th></tr></thead>
            <tbody className="divide-y divide-stone-100">
              {shown.map((r) => (
                <tr key={r.employee.id} className="tabular-nums hover:bg-orange-50">
                  <td className="align-middle"><Link href={`/hr/employees?id=${r.employee.id}&tab=${f === 'wait' ? 'severance' : 'pay'}`} className="block truncate px-3 py-2.5 font-medium">{r.employee.name}</Link></td>
                  {r.pay ? <><td className={`${td} hidden text-right md:table-cell`}>{won(r.pay.base_pay)}</td><td className={`${td} hidden text-right md:table-cell`}>{won(r.pay.fixed_overtime_pay)}</td><td className={`${td} hidden text-right lg:table-cell`}>{won(r.pay.other_allowance)}</td><td className={`${td} text-right font-medium`}>{won(total(r))}</td></>
                    : <><td className={`${td} hidden md:table-cell`} /><td className={`${td} hidden md:table-cell`} /><td className={`${td} hidden lg:table-cell`} /><td className={`${td} text-right text-stone-500`}>미등록</td></>}
                  <td className={`${td} hidden sm:table-cell`}>{r.hasAccount ? '있음' : '없음'}</td>
                  <td className={td}><Link href={`/hr/employees?id=${r.employee.id}&tab=severance`} title={r.employee.left_on ? `지급 기한 ${settleBy(r.employee.left_on)}` : undefined}><Badge>{r.severance}</Badge></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}
export default function HrPayPage(props: { searchParams: Params }) { return <Loading><PayList {...props} /></Loading>; }
