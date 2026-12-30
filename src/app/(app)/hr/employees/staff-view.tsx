// 직원명부의 부서별 화면과 직급 순 화면.
import { Briefcase, Building2, Calculator, Crown, Hammer, Handshake, SprayCan, Users, Wrench, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/split-view';
import { Panel, td, th } from '@/components/ui/board';
import type { Employee } from '@/lib/employees';
import { CODE_LABEL, type Entry } from '@/lib/leave';
import { anniversaries, byRank, departmentOf, groupStaff, tenure, type StaffOrder } from '@/lib/staff';
import { dday } from '@/lib/views';

const ICON: [RegExp, LucideIcon][] = [[/대표/, Crown], [/임원/, Briefcase], [/영업/, Handshake], [/회계|경리|관리/, Calculator], [/판금/, Hammer], [/도장|샌딩/, SprayCan], [/정비/, Wrench]];
const iconOf = (name: string) => ICON.find(([re]) => re.test(name))?.[1] ?? Building2;
type Kinds = Map<string, string | null>;
type Props = { staff: Employee[]; order: StaffOrder; today: string; selected?: string; href: (extra: Record<string, string>) => string; off: Map<string, Entry['code']>; kinds: Kinds };

const Today = ({ e, off, today, plain }: { e: Employee; off: Props['off']; today: string; plain?: boolean }) => {
  const code = off.get(e.id);
  if (code) return <Badge tone="진행 중">{CODE_LABEL[code]}</Badge>;
  if (e.left_on) return <Badge tone="예정">퇴사 예정</Badge>;
  if (e.hired_on.slice(0, 7) === today.slice(0, 7)) return <Badge tone="예정">새 직원</Badge>;
  return plain ? <span className="shrink-0 text-xs text-stone-500">{tenure(e.hired_on, today)}</span> : <Badge tone="완료">근무</Badge>;
};

/** 전체와 부서마다 몇 명인지. 누르면 그 부서만 보인다. */
export function Counts({ staff, order, department, href }: { staff: Employee[]; order: StaffOrder; department?: string; href: (extra: Record<string, string>) => string }) {
  const groups = groupStaff(staff, order);
  const cell = 'flex h-full flex-col px-3.5 py-2.5';
  return (
    <div className="@container"><ul aria-label="인원" className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 @md:grid-cols-4 @4xl:auto-cols-fr @4xl:grid-flow-col @4xl:grid-cols-[1.4fr]">
      <li className={department ? 'bg-white' : 'bg-orange-50'}><Link href={href({})} aria-current={department ? undefined : 'true'} className={`${cell} hover:bg-orange-50`}><span className="flex items-center gap-1.5 text-sm font-semibold text-orange-800"><Users aria-hidden className="size-4" />전체 직원</span><span className="text-[1.75rem] font-extrabold leading-9 tabular-nums text-orange-700">{staff.length}<span className="ml-0.5 text-sm font-semibold">명</span></span></Link></li>
      {groups.map((g) => { const Icon = iconOf(g.name); return <li key={g.name} className={department === g.name ? 'bg-orange-50' : 'bg-white'}><Link href={href({ d: g.name })} aria-current={department === g.name ? 'true' : undefined} className={`${cell} hover:bg-orange-50`}><span className="flex items-center gap-1.5 whitespace-nowrap text-sm text-stone-700"><Icon aria-hidden className="size-4 text-orange-700" />{g.name}</span><span className={`text-2xl font-bold leading-9 tabular-nums ${g.people.length ? '' : 'text-stone-400'}`}>{g.people.length}<span className="ml-0.5 text-sm font-medium text-stone-500">명</span></span></Link></li>; })}
    </ul></div>
  );
}

export function Departments({ staff, order, today, selected, href, off, department }: Props & { department?: string }) {
  const groups = groupStaff(staff, order).filter((g) => (department ? g.name === department : g.people.length));
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16.5rem),1fr))] items-start gap-3">
      {groups.map((g) => { const Icon = iconOf(g.name); return (
        <section key={g.name} aria-label={g.name} className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
          <h2 className="flex min-h-11 items-center gap-2 border-b border-stone-200 px-4 font-semibold"><Icon aria-hidden className="size-4 text-orange-700" /><span className="flex-1">{g.name}</span><span className="text-sm tabular-nums">{g.people.length}명</span></h2>
          <ul className="divide-y divide-stone-100 text-sm">
            {g.people.map((e) => <li key={e.id}><Link href={href({ id: e.id })} scroll={false} aria-current={e.id === selected ? 'true' : undefined} className={`flex min-h-13 items-center gap-2.5 px-4 py-2 ${e.id === selected ? 'bg-orange-50' : 'hover:bg-stone-50'}`}><span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full bg-stone-100 font-bold text-stone-600">{e.name[0]}</span><span className="min-w-0 flex-1"><strong>{e.name}</strong><span className="ml-2 text-stone-600">{e.position || '직위 없음'}</span></span><Today e={e} off={off} today={today} plain /></Link></li>)}
            {!g.people.length && <li className="px-4 py-6 text-center text-stone-500">직원이 없습니다.</li>}
          </ul>
        </section>); })}
    </div>
  );
}

export function Ranks({ staff, order, today, selected, href, off, kinds }: Props) {
  const list = [...staff].sort(byRank(order));
  return (
    <section aria-label="직급 순" className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
      <table className="w-full text-sm">
        <thead className="bg-stone-50"><tr><th className={th}>직급</th><th className={th}>이름</th><th className={th}>부서</th><th className={`${th} hidden md:table-cell`}>근무 구분</th><th className={`${th} hidden sm:table-cell`}>입사일</th><th className={`${th} hidden xl:table-cell`}>근속</th><th className={th}>오늘</th></tr></thead>
        <tbody className="divide-y divide-stone-100">
          {list.map((e, i) => { const same = i > 0 && list[i - 1].position === e.position; return (
            <tr key={e.id} className={e.id === selected ? 'bg-orange-50' : 'hover:bg-stone-50'}>
              <td className={`${td} whitespace-nowrap ${same ? 'text-stone-500' : 'font-semibold'}`}>{e.position || '없음'}</td>
              <td className="p-0"><Link href={href({ id: e.id })} scroll={false} aria-current={e.id === selected ? 'true' : undefined} className="flex min-h-11 items-center whitespace-nowrap px-3 font-semibold hover:underline">{e.name}</Link></td>
              <td className={`${td} whitespace-nowrap`}>{departmentOf(e, order)}</td><td className={`${td} hidden md:table-cell`}>{kinds.get(e.id) ?? '-'}</td><td className={`${td} hidden whitespace-nowrap tabular-nums sm:table-cell`}>{e.hired_on}</td><td className={`${td} hidden whitespace-nowrap xl:table-cell`}>{tenure(e.hired_on, today)}</td><td className={td}><Today e={e} off={off} today={today} /></td>
            </tr>); })}
        </tbody>
      </table>
    </section>
  );
}

const Lines = ({ rows, empty }: { rows: { key: string; href: string; title: string; sub?: string; badge: string; tone?: string }[]; empty: string }) => (rows.length
  ? <ul className="divide-y divide-stone-100 text-sm">{rows.slice(0, 6).map((r) => <li key={r.key}><Link href={r.href} className="flex min-h-11 items-center gap-2 px-4 py-1.5 hover:bg-orange-50"><span className="min-w-0 flex-1 truncate">{r.title}{r.sub && <span className="ml-2 text-xs text-stone-500">{r.sub}</span>}</span><Badge tone={r.tone}>{r.badge}</Badge></Link></li>)}{rows.length > 6 && <li className="px-4 py-2 text-xs text-stone-500">외 {rows.length - 6}명</li>}</ul>
  : <p className="px-4 py-5 text-center text-sm text-stone-500">{empty}</p>);

export function StaffNotes({ staff, order, today, off, href, missing }: Pick<Props, 'staff' | 'order' | 'today' | 'off' | 'href'> & { /** 근로계약서 기록이 없는 직원. 지정받지 않았으면 null. */ missing: { id: string; name: string }[] | null }) {
  const away = staff.filter((e) => off.has(e.id));
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16.5rem),1fr))] items-start gap-3 fit:[&>section]:h-auto">
      <Panel title="오늘 자리 비움" note={`${away.length}명`} more={{ href: '/hr/leave', label: '근태 보기' }}><Lines empty="모두 근무합니다." rows={away.map((e) => ({ key: e.id, href: '/hr/leave', title: e.name, sub: departmentOf(e, order), badge: CODE_LABEL[off.get(e.id)!], tone: '진행 중' }))} /></Panel>
      {missing && <Panel title="근로계약서 기록 없음" note={`${missing.length}명`} more={{ href: '/hr/papers?f=none', label: '모두 보기' }}><Lines empty="모두 적었습니다." rows={missing.map((m) => ({ key: m.id, href: `${href({ id: m.id })}&tab=papers`, title: m.name, badge: '입력 필요' }))} /></Panel>}
      <Panel title="다가오는 입사일" note="60일 안"><Lines empty="60일 안에 돌아오는 입사일이 없습니다." rows={anniversaries(staff, today, 60).map((a) => ({ key: a.person.id, href: href({ id: a.person.id }), title: a.person.name, sub: `입사 ${a.years}년`, badge: dday(a.day, today), tone: '종료' }))} /></Panel>
    </div>
  );
}
