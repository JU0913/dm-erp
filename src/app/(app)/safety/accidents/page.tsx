import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Rules } from '@/components/ui/rules';
import { ConfirmButton } from '@/components/ui/save-form';
import { SiteLinks } from '@/components/ui/sites';
import { listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { card, primaryButton, secondaryButton } from '@/components/ui/styles';
import { PAGE_RULES } from '@/config/rules';
import { readAccidents } from '@/lib/accident-data';
import { accidentPath, counts, reportDue, type Accident } from '@/lib/accidents';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { AccidentForm } from './accident-form';
import { deleteAccident } from './actions';

export const metadata: Metadata = { title: '산업재해 | 디엠 ERP' };
const PATH = '/safety/accidents';
type Params = Promise<{ id?: string; new?: string; edit?: string }>;

function Detail({ accident: a, today }: { accident: Accident; today: string }) {
  const due = reportDue(a);
  const next = Number(a.occurred_on.slice(0, 4)) + 1;
  const day = (value: string | null) => value && formatDay(value);
  const facts = [
    ['사고가 난 날', `${formatDay(a.occurred_on)}${a.occurred_time ? ` ${a.occurred_time.slice(0, 5)}` : ''}`], ['장소', a.place], ['사고 내용', a.description], ['다친 곳과 정도', a.injury], ['원인', a.cause], ['재발방지 대책', a.prevention],
    ['필요한 휴업', a.absence], ['실제로 쉰 날', a.rest_days === null ? '' : `${a.rest_days}일`], ['조사표 낸 날', day(a.reported_on)], ['산재 신청', a.claim], ['신청한 날', day(a.applied_on)], ['결정된 날', day(a.decided_on)], ['서류 보관 위치', a.evidence], ['메모', a.note],
  ].filter(([, value]) => value);
  const empty = [['장소', a.place], ['원인', a.cause], ['재발방지 대책', a.prevention]].filter(([, value]) => !value).map(([name]) => name);
  return (
    <div className="space-y-5">
      <h2 className="text-lg font-bold">{a.victim} 님 사고</h2>
      {due && (
        <p className={`rounded-xl px-4 py-3 text-sm ${due < today ? 'bg-red-50 text-red-800' : 'bg-amber-50 text-amber-900'}`}>
          산업재해조사표 제출 기한은 <strong>{formatDay(due)}</strong>{due < today ? '이었습니다. 이미 냈으면 낸 날을 적으세요.' : '입니다.'}{a.absence === '확인 중' && ' 3일 이상 쉬어야 하는지 병원 소견을 확인하세요.'}
        </p>
      )}
      {empty.length > 0 && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">법에서 남기라고 한 {empty.join(', ')}이(가) 비어 있습니다.</p>}
      <dl className="divide-y divide-stone-100 text-sm">
        {facts.map(([name, value]) => <div key={name} className="grid grid-cols-[6.5rem_1fr] gap-3 py-2.5"><dt className="text-stone-500">{name}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}
      </dl>
      <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">
        {counts(a) ? `이 기록으로 ${next}년 정기 안전보건교육은 원래 시간대로 셉니다.` : '불승인이라 산재 건수에서 뺐습니다.'} <Link href="/training/settings" className="font-medium text-orange-700 underline">교육 대상·기준 보기</Link>
      </p>
      <div className="flex flex-wrap gap-2">
        <Link href={`${accidentPath(a.id)}&edit`} className={secondaryButton}>수정</Link>
        <ConfirmButton action={deleteAccident} id={a.id} label="삭제" question="이 산업재해 기록을 삭제할까요? 잘못 적은 기록만 삭제하세요." />
      </div>
    </div>
  );
}

async function Accidents({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc('has_grant', { wanted: 'accident' });
  if (!allowed) {
    return (
      <div className={`mx-auto max-w-xl space-y-4 ${card}`}>
        <h1 className="text-xl font-bold">산업재해</h1>
        <p className="text-sm text-stone-600">다친 내용은 민감한 정보라 관리자도 따로 지정해야 볼 수 있습니다. 사용자·권한의 &lsquo;산업재해를 볼 수 있는 사람&rsquo;에서 <strong>볼 수 있게 하기</strong>를 누르세요.</p>
        <Link href="/settings/users#accident" className={primaryButton}>사용자·권한 열기</Link>
      </div>
    );
  }
  const params = await searchParams;
  const today = todayInSeoul();
  const [accidents, people] = await Promise.all([
    readAccidents(supabase), supabase.from('employees').select('id, name, department, position, left_on, deleted_at').order('name').limit(1000),
  ]);
  if (people.error) throw new Error('직원 명단을 읽지 못했습니다.');
  const selected = accidents.find((a) => a.id === params.id);
  const employees = people.data.filter((e) => !e.deleted_at || e.id === selected?.employee_id)
    .map((e) => ({ id: e.id, name: e.name, info: [e.department, e.position, e.left_on && e.left_on < today && '퇴직'].filter(Boolean).join(' ') }));
  const detail = params.new !== undefined ? <><h2 className="mb-4 text-lg font-bold">산업재해 적기</h2><AccidentForm key="new" employees={employees} today={today} /></>
    : selected && (params.edit !== undefined ? <><h2 className="mb-4 text-lg font-bold">산업재해 수정</h2><AccidentForm key={selected.id} accident={selected} employees={employees} today={today} /></>
      : <Detail accident={selected} today={today} />);
  const years = [...new Set(accidents.map((a) => a.occurred_on.slice(0, 4)))];
  return (
    <SplitView
      title="산업재해"
      description="사고마다 한 건씩 적습니다. 여기 적은 건수가 교육 대상·기준에 자동으로 반영됩니다."
      actions={<Link href={`${PATH}?new`} className={primaryButton}>산업재해 적기</Link>}
      backHref={PATH}
      detail={detail}
      list={
        <>
          <SiteLinks id="accidents" />
          <Rules rules={PAGE_RULES.accidents} />
          {accidents.length === 0 && <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">아직 적은 산업재해가 없습니다.</p>}
          {years.map((y) => {
            const items = accidents.filter((a) => a.occurred_on.startsWith(y));
            const excluded = items.filter((a) => !counts(a)).length;
            return (
              <section key={y}>
                <h2 className="mb-3 font-semibold">{y}년 {items.length}건{excluded > 0 && ` (불승인 ${excluded}건 포함)`}</h2>
                <ul className={listBox}>
                  {items.map((a) => <ListLink key={a.id} href={accidentPath(a.id)} selected={a.id === selected?.id} title={a.victim} sub={`${formatDay(a.occurred_on)}${a.place && ` · ${a.place}`}`} badge={reportDue(a) ? '조사표 확인' : a.claim} />)}
                </ul>
              </section>
            );
          })}
        </>
      }
    />
  );
}

export default function AccidentsPage(props: { searchParams: Params }) {
  return <Loading><Accidents {...props} /></Loading>;
}
