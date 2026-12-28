import { ArrowRight, Check, Plus, Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Level, Risks } from '@/components/work/views';
import { Empty, PageHead, Panel } from '@/components/ui/board';
import { Rules } from '@/components/ui/rules';
import { Badge, Loading } from '@/components/ui/split-view';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { PAGE_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { riskSteps, stepState } from '@/lib/safety';
import { createClient } from '@/lib/supabase/server';
import { dday } from '@/lib/views';
import { byUrgency, dayOf, isClosed, ofMenu, workHref } from '@/lib/work';
import { readWork } from '@/lib/work-data';

export const metadata: Metadata = { title: '위험성평가 | 디엠 ERP' };
type Params = Promise<{ y?: string }>;

async function Risk({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const today = todayInSeoul();
  const now = Number(today.slice(0, 4));
  const { y } = await searchParams;
  const chosen = [now - 1, now, now + 1].find((n) => n === Number(y)) ?? now;
  const all = await readWork(await createClient());
  const steps = riskSteps(all, chosen);
  const actions = ofMenu(all, 'risk-actions').filter((r) => dayOf(r).startsWith(String(chosen)) || !isClosed(r)).sort(byUrgency);
  const hazards = ofMenu(all, 'risk-assessments').filter((r) => dayOf(r).startsWith(String(chosen)) || !isClosed(r));
  const done = actions.filter(isClosed).length;
  return (
    <div className="space-y-4">
      <PageHead title="위험성평가" sub="단계나 할 일을 누르면 그 화면이 열립니다" actions={<>
        <nav aria-label="연도" className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5 text-sm">{[now - 1, now, now + 1].map((n) => <Link key={n} href={`/safety/risk?y=${n}`} aria-current={n === chosen ? 'true' : undefined} className={`inline-flex min-h-9 items-center rounded-lg px-3 ${n === chosen ? 'bg-stone-800 font-semibold text-white' : 'hover:bg-stone-100'}`}>{n}년</Link>)}</nav>
        <a href="/print/work/risk-assessments?o=l" target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />평가표 출력</a><Link href="/work/risk-assessments?new" className={primaryButton}><Plus aria-hidden className="size-4" />위험요인 추가</Link></>} />
      <ol aria-label="위험성평가 단계" className="grid gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 sm:grid-cols-2 xl:grid-cols-5">
        {steps.map((s, i) => { const state = stepState(s); return (
          <li key={s.key} className={`p-3.5 ${state === 'now' ? 'bg-orange-50' : 'bg-white'}`}>
            <Link href={s.href} className="mb-1.5 flex min-h-9 items-center gap-2.5 font-bold hover:underline"><span className={`grid size-7 shrink-0 place-items-center rounded-full text-sm ${state === 'done' ? 'bg-stone-800 text-white' : state === 'now' ? 'border-2 border-orange-600 bg-white text-orange-700' : 'border-[1.5px] border-stone-300 bg-white text-stone-600'}`}>{state === 'done' ? <Check aria-label="마침" className="size-4" /> : i + 1}</span>{s.label}</Link>
            <ul className="text-sm">{s.items.map((t) => <li key={t.label}><Link href={t.href} className="flex min-h-8 items-center gap-2 rounded-lg px-1 hover:bg-orange-100"><span className={`grid size-4 shrink-0 place-items-center rounded ${t.state === 'done' ? 'bg-stone-700 text-white' : t.state === 'now' ? 'border-[1.5px] border-orange-600' : 'border-[1.5px] border-stone-300'}`}>{t.state === 'done' && <Check aria-hidden className="size-3" />}</span><span className={`flex-1 ${t.state === 'now' ? 'font-semibold text-orange-800' : 'text-stone-700'}`}>{t.label}<span className="sr-only">{t.state === 'done' ? ' 마침' : t.state === 'now' ? ' 하는 중' : ' 아직'}</span></span>{t.note && <span className="text-xs tabular-nums text-stone-600">{t.note}</span>}</Link></li>)}</ul>
          </li>); })}
      </ol>
      <div className="grid items-start gap-4 xl:grid-cols-[1.35fr_1fr]">
        <Risks records={hazards} all={all} href={(extra) => `/work/risk-assessments?${new URLSearchParams(extra)}`} />
        <Panel title="개선대책" note={`${actions.length}건 중 ${done}건 끝남`} more={{ href: '/work/risk-actions', label: '전체 보기' }}>
          {actions.length === 0 ? <Empty>위험요인에서 개선조치 만들기를 누르면 여기에 나옵니다.</Empty> : <ul className="divide-y divide-stone-100 text-sm">{actions.slice(0, 8).map((r) => (
            <li key={r.id}><Link href={workHref(r)} className="block px-4 py-2.5 hover:bg-orange-50"><span className="flex items-start gap-2"><strong className="flex-1">{r.title}</strong><Badge tone={isClosed(r) ? '완료' : r.due_on && r.due_on < today ? '기한 지남' : '예정'}>{isClosed(r) ? '완료' : r.due_on ? dday(r.due_on, today) : '기한 없음'}</Badge></span><span className="mt-1 flex items-center gap-1.5 text-xs text-stone-600">조치 전 {r.data.before ? <Level value={String(r.data.before)} /> : '적지 않음'}<ArrowRight aria-hidden className="size-3.5" />조치 후 {r.data.after ? <Level value={String(r.data.after)} /> : '확인 전'}</span></Link></li>))}</ul>}
        </Panel>
      </div>
      <Rules rules={PAGE_RULES.risk} />
    </div>
  );
}
export default function RiskPage(props: { searchParams: Params }) { return <Loading><Risk {...props} /></Loading>; }
