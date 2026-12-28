import { Printer, Users } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PageHead } from '@/components/ui/board';
import { Loading } from '@/components/ui/split-view';
import { card, primaryButton, secondaryButton } from '@/components/ui/styles';
import type { DutyLevel } from '@/config/safety';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { readOfficeDocs } from '@/lib/office-docs';
import { orgChart, readOrg } from '@/lib/safety';
import { readStaffOrder } from '@/lib/staff';
import { createClient } from '@/lib/supabase/server';
import { readPeople } from '@/lib/training-data';
import { OrgForm } from './org-form';

export const metadata: Metadata = { title: '안전보건 조직도·업무분장 | 디엠 ERP' };
type Params = Promise<{ mode?: string }>;
const LEVEL: Record<DutyLevel, string> = { 책임: 'bg-stone-800 text-white', 실행: 'bg-orange-100 text-orange-800', 확인: 'border border-stone-300 text-stone-700', 참여: 'bg-stone-100 text-stone-700', '-': 'text-stone-400' };
const Level = ({ value }: { value: DutyLevel }) => <span className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${LEVEL[value]}`}>{value}</span>;
const Node = ({ role, name, note, top }: { role: string; name: string; note?: string; top?: boolean }) => (
  <div className={`w-full rounded-xl px-3 py-2.5 text-center ${top ? 'bg-stone-800 text-white' : 'border-[1.5px] border-orange-400 bg-white'}`}><p className={`text-xs font-semibold ${top ? 'text-orange-200' : 'text-orange-800'}`}>{role}</p><p className="font-bold">{name}</p>{note && <p className={`text-xs ${top ? 'text-stone-200' : 'text-stone-600'}`}>{note}</p>}</div>
);
const person = (p: { name: string; position: string } | null) => (p ? `${p.name} ${p.position}`.trim() : '아직 정하지 않음');
const pipe = 'mx-auto w-0.5 bg-stone-300';

async function Org({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { mode } = await searchParams;
  const supabase = await createClient();
  const today = todayInSeoul();
  const [docs, people, orders, companies] = await Promise.all([readOfficeDocs(supabase, 'org'), readPeople(supabase), readOfficeDocs(supabase, 'staff-order'), supabase.from('company_profiles').select('ceo_name, effective_from').is('deleted_at', null)]);
  const doc = readOrg(docs[0]?.body);
  const { ceo, officer, teams } = orgChart(doc, people, readStaffOrder(orders[0]?.body), today);
  const total = Number(Boolean(ceo)) + new Set([...(officer ? [officer.id] : []), ...teams.flatMap((t) => [t.head?.id, ...t.members.map((m) => m.id)])].filter(Boolean)).size;
  const working = people.filter((p) => p.hired_on <= today && (!p.left_on || p.left_on >= today));
  const head = <PageHead title="조직도·업무분장" sub={docs[0] ? `${formatDay(docs[0].effective_on)}에 정함 · 이름은 직원명부를 따라 바뀝니다` : '부서와 이름은 직원명부에서 가져옵니다'} actions={<>{mode === 'edit' ? <Link href="/safety/org" className={secondaryButton}>고치지 않기</Link> : <Link href="/safety/org?mode=edit" className={primaryButton}>담당자·업무 바꾸기</Link>}<a href="/print/safety?doc=org&o=l" target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />게시용 인쇄</a></>} />;
  if (mode === 'edit') return <div className="space-y-4">{head}<div className={`${card} max-w-4xl`}><OrgForm doc={doc} staff={working.map((p) => ({ id: p.id, name: person(p) }))} teams={teams.map((t) => ({ department: t.department, head: t.head?.id ?? '', duty: t.duty }))} /></div></div>;
  const blank = !officer || teams.some((t) => !t.head && t.members.some((m) => m.target?.work_kind === '현장직'));
  return (
    <div className="space-y-4">
      {head}
      {blank && teams.length > 0 && <p className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm">실무담당자나 관리감독자를 아직 정하지 않은 곳이 있습니다. <Link href="/safety/org?mode=edit" className="font-medium text-orange-700 underline">담당자 정하기</Link></p>}
      <section aria-label="조직도" className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <h2 className="flex min-h-11 items-center gap-2 border-b border-stone-200 px-4 font-semibold"><Users aria-hidden className="size-4 text-orange-700" /><span className="flex-1">안전보건 조직도</span><span className="text-xs text-stone-600">{total}명 · {formatDay(today)}</span></h2>
        {!teams.length ? <p className="px-4 py-10 text-center text-sm text-stone-600">직원명부에 직원을 등록하면 조직도가 만들어집니다. <Link href="/hr/employees?mode=new" className="text-orange-700 underline">직원 추가</Link></p> : (
          <div className="p-4 text-sm lg:p-5">
            <div className="mx-auto max-w-72"><Node top role="안전보건 총괄" name={ceo ? person(ceo) : pickEffective(companies.data ?? [], today)?.ceo_name ? `${pickEffective(companies.data ?? [], today)!.ceo_name} 대표이사` : '아직 정하지 않음'} note="방침·목표·예산을 정하고 결과를 확인" /></div>
            <div className="relative lg:h-32"><div aria-hidden className={`${pipe} hidden h-full lg:block`} /><div aria-hidden className={`${pipe} h-4 lg:hidden`} />
              <div aria-hidden className="absolute left-1/2 top-1/2 hidden h-0.5 w-24 bg-stone-300 lg:block" />
              <div className="mx-auto max-w-72 lg:absolute lg:left-[calc(50%+6rem)] lg:top-1/2 lg:w-72 lg:-translate-y-1/2"><Node role="안전보건 실무담당자" name={person(officer)} note="서류·교육·검진 일정 관리" /></div>
              <div aria-hidden className={`${pipe} h-4 lg:hidden`} /></div>
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] lg:gap-x-0 lg:gap-y-5">
              {teams.map((t, i) => (
                <li key={t.department} className="flex flex-col">
                  <div aria-hidden className={`hidden h-0.5 bg-stone-300 lg:block ${teams.length === 1 ? 'invisible' : i === 0 ? 'ml-[50%]' : i === teams.length - 1 ? 'mr-[50%]' : ''}`} /><div aria-hidden className={`${pipe} hidden h-3.5 lg:block`} />
                  <div className="flex flex-1 flex-col lg:px-1.5"><Node role={t.head ? `${t.department} 관리감독자` : t.department} name={t.head ? person(t.head) : `${t.members.length}명`} note={t.duty || undefined} />
                    {t.members.length > 0 && <><div aria-hidden className={`${pipe} h-2.5`} /><ul className="flex flex-1 flex-wrap content-start justify-center gap-1.5 rounded-xl border border-stone-200 p-2.5">{t.members.map((m) => <li key={m.id}><Link href={`/hr/employees?id=${m.id}`} className="inline-flex min-h-7 items-center rounded-full bg-stone-100 px-2.5 text-xs hover:bg-orange-100">{m.name}</Link></li>)}</ul></>}</div>
                </li>))}
            </ul>
          </div>)}
      </section>
      <section id="duties" aria-label="업무분장" className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <h2 className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 border-b border-stone-200 px-4 font-semibold">업무분장<span className="text-xs font-normal text-stone-600">책임: 끝까지 챙김 · 실행: 직접 함 · 확인: 결과를 봄</span></h2>
        <div className="overflow-x-auto"><table className="w-full min-w-[38rem] text-sm"><thead className="bg-stone-50 text-xs text-stone-600"><tr><th className="px-4 py-2 text-left font-medium">업무</th>{['대표이사', '실무담당자', '관리감독자', '직원'].map((h) => <th key={h} className="px-2 py-2 text-center font-medium">{h}</th>)}<th className="px-4 py-2 text-left font-medium">하는 때</th></tr></thead>
          <tbody className="divide-y divide-stone-100">{doc.duties.map((d) => <tr key={d.task}><th className="px-4 py-2.5 text-left font-semibold">{d.task}</th>{([d.ceo, d.officer, d.supervisor, d.staff]).map((v, i) => <td key={i} className="px-2 text-center"><Level value={v} /></td>)}<td className="px-4 text-stone-700">{d.when}</td></tr>)}</tbody></table></div>
      </section>
    </div>
  );
}
export default function OrgPage(props: { searchParams: Params }) { return <Loading><Org {...props} /></Loading>; }
