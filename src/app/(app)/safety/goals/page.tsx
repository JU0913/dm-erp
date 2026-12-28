import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PageHead } from '@/components/ui/board';
import { Badge, Loading } from '@/components/ui/split-view';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { metricOf } from '@/config/safety';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { readOfficeDocs } from '@/lib/office-docs';
import { goalState, readGoals, readings, suggestGoals } from '@/lib/safety';
import { readGoalInput } from '@/lib/safety-data';
import { createClient } from '@/lib/supabase/server';
import { ofMenu, isClosed } from '@/lib/work';
import { readWork } from '@/lib/work-data';
import { Plus, Printer, Sparkles } from 'lucide-react';
import { GoalForm } from './goal-form';

export const metadata: Metadata = { title: '안전보건 목표 | 디엠 ERP' };
type Params = Promise<{ y?: string; mode?: string }>;
const PATH = '/safety/goals';
const TONE = { 달성: '완료', '진행 중': '예정', 넘음: '조치 필요', '자료 없음': '종료', '시작 전': '종료' } as const;

async function Goals({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { y, mode } = await searchParams;
  const today = todayInSeoul();
  const now = Number(today.slice(0, 4));
  const year = [now - 1, now, now + 1].find((n) => n === Number(y)) ?? now;
  const supabase = await createClient();
  const records = await readWork(supabase);
  // 아직 오지 않은 해는 올해 자료를 보고 정한다.
  const source = Math.min(year, now);
  const [docs, input] = await Promise.all([readOfficeDocs(supabase, 'goals', year), readGoalInput(supabase, records, source, today)]);
  const goals = readGoals(docs[0]?.body);
  const values = readings(input);
  const started = `${year}-01-01` <= today;
  const states = goals.map((g) => ({ g, metric: metricOf(g.key), reading: values[g.key as keyof typeof values], state: goalState(g, values[g.key as keyof typeof values], started) }));
  const met = states.filter((s) => s.state.met).length;
  const working = input.people.filter((p) => p.hired_on <= today && (!p.left_on || p.left_on >= today)).length;
  const facts = [['직원명부', `${working}명`], ['산업재해', `${input.accidents}건`], ['개선대책', values.actions.note], ['교육 기록', values.training.note], ['설비대장', `${ofMenu(records, 'equipment').filter((r) => !isClosed(r)).length}대`], ['검사·점검', values.checks.note]];
  const open = mode === 'auto' || mode === 'edit' || !goals.length;
  const base = `${PATH}?y=${year}`;
  return (
    <div className="space-y-4">
      <PageHead title="안전보건 목표" sub={goals.length ? (started ? `${goals.length}개 중 ${met}개 달성` : `${goals.length}개, ${year}년에 시작`) : `${year}년 목표를 아직 정하지 않았습니다`} actions={<>
        <nav aria-label="연도" className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5 text-sm">{[now - 1, now, now + 1].map((n) => <Link key={n} href={`${PATH}?y=${n}`} aria-current={n === year ? 'true' : undefined} className={`inline-flex min-h-9 items-center rounded-lg px-3 ${n === year ? 'bg-stone-800 font-semibold text-white' : 'hover:bg-stone-100'}`}>{n}년</Link>)}</nav>
        {goals.length > 0 && <a href={`/print/safety?doc=goals&y=${year}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />인쇄</a>}
        {goals.length > 0 && <Link href={`${base}&mode=edit`} className={secondaryButton}>목표 고치기</Link>}
        <Link href={`${base}&mode=auto`} className={primaryButton}><Sparkles aria-hidden className="size-4" />우리 회사 자료로 자동 설정</Link></>} />
      <div className={`grid items-start gap-4 ${open && goals.length ? 'lg:grid-cols-[minmax(0,1fr)_25rem]' : ''}`}>
        {goals.length > 0 && <ul aria-label="목표" className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16rem),1fr))] gap-3">
          {states.map(({ g, metric, reading, state }) => { const inside = (
            <><span className="flex items-start gap-2"><strong className="flex-1 text-[15px] leading-snug">{g.title}</strong><Badge tone={TONE[state.label]}>{state.label}</Badge></span>
              {metric ? <span className="flex items-end justify-between gap-2"><span><span className="block text-xs text-stone-600">목표</span><strong className="text-2xl tabular-nums">{g.target}{metric.unit}{metric.way === 'least' && metric.unit !== '%' && <span className="text-sm font-medium"> 이상</span>}</strong></span><span className="text-right"><span className="block text-xs text-stone-600">지금</span><strong className="text-lg tabular-nums">{started && reading?.value !== null ? `${reading.value}${metric.unit}` : '-'}</strong></span></span> : <span className="text-stone-700">{g.text || '내용을 적지 않았습니다'}</span>}
              <span className="mt-auto block"><span aria-hidden className="block h-2 overflow-hidden rounded-full bg-stone-200"><span className={`block h-full rounded-full ${state.label === '넘음' ? 'bg-red-600' : state.met ? 'bg-stone-700' : 'bg-orange-400'}`} style={{ width: `${state.percent}%` }} /></span><span className="mt-1.5 flex justify-between gap-2 text-xs text-stone-600"><span>{g.owner || '담당 없음'}</span><span className="text-right">{metric ? (started ? reading?.note : `${metric.source}에서 셉니다`) : '직접 확인'}</span></span></span></>);
            const look = 'flex h-full min-h-40 flex-col gap-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm';
            return <li key={g.key}>{metric ? <Link href={metric.href} className={`${look} hover:border-orange-400`}>{inside}</Link> : <div className={look}>{inside}</div>}</li>; })}
          <li><Link href={`${base}&mode=edit`} className="grid h-full min-h-40 place-items-center rounded-2xl border-[1.5px] border-dashed border-orange-300 bg-orange-50 text-sm font-semibold text-orange-800 hover:border-orange-500"><span className="flex flex-col items-center gap-1"><Plus aria-hidden className="size-5" />목표 직접 추가</span></Link></li>
        </ul>}
        {open && <GoalForm key={`${year}-${mode === 'edit'}-${docs[0]?.id}`} year={year} source={source} auto={mode !== 'edit'} facts={facts} saved={goals} suggestions={suggestGoals(values)} closeHref={goals.length ? base : undefined} wide={!goals.length} />}
      </div>
    </div>
  );
}
export default function GoalsPage(props: { searchParams: Params }) { return <Loading><Goals {...props} /></Loading>; }
