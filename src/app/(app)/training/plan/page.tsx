import { Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Rules } from '@/components/ui/rules';
import { Loading, SplitView } from '@/components/ui/split-view';
import { card, primaryButton, secondaryButton } from '@/components/ui/styles';
import { TRAINING_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { forYear, halfTotals, hours, planOf, sessionHref, TRAINING_START, withoutTargets, yearPlan, type PlanItem } from '@/lib/training';
import { readTraining } from '@/lib/training-data';
import { Stepper } from '../../hr/leave/leave-header';
import { PlanForm } from './plan-form';

export const metadata: Metadata = { title: '연간 교육일정표 | 디엠 ERP' };
const PATH = '/training/plan';
const FIRST = Number(TRAINING_START.slice(0, 4));
const TONE: Record<PlanItem['state'], string> = {
  실시: 'bg-green-100 text-green-800', 예정: 'bg-orange-100 text-orange-800', 계획: 'bg-stone-100 text-stone-600', 늦음: 'bg-red-100 text-red-800', '안 함': 'bg-stone-100 text-stone-400',
};

type Params = Promise<{ y?: string; course?: string; slot?: string }>;

async function PlanPageBody({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const wanted = Number(params.y);
  const year = Number.isInteger(wanted) && wanted >= FIRST && wanted <= 2099 ? wanted : Math.max(FIRST, Number(today.slice(0, 4)));
  const data = await readTraining(await createClient());
  const items = yearPlan({ ...data, year, today });
  const missing = withoutTargets(data.courses, data.people);
  const step = (y: number) => (y < FIRST || y > 2099 ? undefined : { href: `${PATH}?y=${y}`, label: `${y}년` });
  const selected = items.find((i) => i.slot && i.slot === params.slot && i.course.code === params.course);
  const detail = selected && (
    <div key={`${selected.course.id}-${selected.slot}`} className="space-y-5">
      <div>
        <h2 className="text-lg font-bold">{selected.course.name}</h2>
        <p className="mt-1 text-sm text-stone-600">{selected.detail} · {selected.when}</p>
      </div>
      {selected.state !== '안 함' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Link href={sessionHref(selected.course, selected.slot!)} className={primaryButton}>교육 기록하기</Link>
            <a href={`/print/training?course=${selected.course.code}&y=${year}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />서류 한번에 인쇄</a>
          </div>
          <p className="text-sm text-stone-500">아래에 저장한 날짜, 시간, 장소, 강사, 내용이 그대로 채워집니다.</p>
        </div>
      )}
      <Rules rules={TRAINING_RULES[selected.course.code]} />
      <PlanForm course={selected.course} slot={selected.slot!} plan={planOf(data.plans, selected.course.id, selected.slot!)} />
    </div>
  );
  return (
    <SplitView
      title="연간 교육일정표"
      description="교육을 누르면 날짜, 시간, 장소, 강사를 정할 수 있습니다."
      actions={<Stepper label={`${year}년`} prev={step(year - 1)} next={step(year + 1)} />}
      backHref={`${PATH}?y=${year}`}
      detail={detail}
      list={
        <>
          <div className="flex flex-wrap gap-2">
            <Link href={`/documents/new?plan=${year}`} className={primaryButton}>연간 교육계획서 만들기 · 인쇄</Link>
            {data.courses.some((c) => c.is_active && c.code === 'disability') && <a href={`/print/training?course=disability&y=${year}&forms=poster`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />장애인 인식개선 게시자료 인쇄</a>}
          </div>
          {missing.length > 0 && (
            <p className="rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900">
              <strong>{missing.map((c) => c.name).join(', ')}</strong>은(는) 대상이 없어 일정에 넣지 못했습니다. <Link href="/training/settings" className="font-medium underline">교육 대상·기준</Link>에서 해당하는 직원을 정해 주세요.
            </p>
          )}
          {data.courses.filter((c) => c.is_active && c.monthly).map((c) => (
            <section key={c.id} className={card}>
              <h2 className="text-sm font-semibold">{c.name}: 이 일정대로 하면</h2>
              <ul className="mt-1 space-y-1 text-sm">
                {halfTotals(forYear(c, year), items, data.people).map((h) => (
                  <li key={h.label} className={h.short ? 'text-red-700' : 'text-stone-700'}>
                    {h.label} 현장직 {hours(h.field)} / {hours(forYear(c, year).field_minutes)}, 사무직 {hours(h.office)} / {hours(forYear(c, year).office_minutes)}{h.short && ' · 법정 시간보다 모자랍니다'}
                  </li>
                ))}
              </ul>
            </section>
          ))}
          <div className="grid gap-4 sm:grid-cols-2">
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
              const rows = items.filter((i) => i.month === m);
              return (
                <section key={m} aria-label={`${m}월`} className={`${card} ${today.startsWith(`${year}-${String(m).padStart(2, '0')}`) ? 'ring-2 ring-orange-500' : ''}`}>
                  <h2 className="mb-2 font-semibold">{m}월</h2>
                  {rows.length === 0 && <p className="text-sm text-stone-500">교육이 없습니다.</p>}
                  <ul className="divide-y divide-stone-100 text-sm">
                    {rows.map((r, n) => (
                      <li key={n}>
                        <Link href={r.href} aria-current={r === selected ? 'true' : undefined} className={`flex min-h-11 items-start justify-between gap-3 py-2.5 hover:text-orange-700 ${r === selected ? 'text-orange-700' : ''}`}>
                          <span className="min-w-0"><span className="block font-medium">{r.course.name}</span><span className="block text-stone-600">{r.detail}</span><span className="block text-stone-500">{r.when}</span></span>
                          <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${TONE[r.state]}`}>{r.state}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              );
            })}
          </div>
        </>
      }
    />
  );
}

export default function PlanPage(props: { searchParams: Params }) {
  return <Loading><PlanPageBody {...props} /></Loading>;
}
