'use client';

import { Check, FileUp, Pencil, Plus, Printer, X } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { PageHead } from '@/components/ui/board';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { isOff, MARKS, planCells, planRate, QUARTERS, type GoalPlan, type Mark, type PlanRow, type Source } from '@/lib/goal-plan';
import { readPlanFile, saveGoalPlan } from '../../doc-actions';

const PATH = '/safety/goals/plan';
const th = 'border-b border-r border-stone-200 bg-stone-50 px-2 py-2 text-left text-xs font-semibold text-stone-600 last:border-r-0';
const td = 'border-b border-r border-stone-200 px-2 py-1.5 align-middle last:border-r-0';
const small = `${input} !min-h-9 !px-2 text-sm`;

export function PlanTable({ year, years, today, saved, plan, sources }: { year: number; years: number[]; today: string; saved: boolean; plan: GoalPlan; sources: Record<string, Source> }) {
  const router = useRouter();
  const [draft, setDraft] = useState<GoalPlan | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, start] = useTransition();
  const shown = draft ?? plan;
  const change = (key: string, part: Partial<PlanRow>) => setDraft((d) => d && { ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, ...part } : r)) });
  const flip = <T,>(list: T[], i: number, value: T) => list.map((v, n) => (n === i ? value : v));
  const save = (next: GoalPlan) => start(async () => {
    const result = await saveGoalPlan(next, year);
    setMessage({ ok: Boolean(result?.ok), text: result?.message ?? '저장하지 못했습니다.' });
    if (result?.ok) { setDraft(null); router.replace(`${PATH}?y=${year}`); }
  });
  const load = (file: File | undefined) => file && start(async () => {
    const form = new FormData();
    form.set('file', file);
    const result = await readPlanFile(form);
    if (result.ok) { setDraft(result.plan); setMessage({ ok: true, text: `파일에서 ${result.plan.rows.length}개를 읽었습니다. 내용을 보고 저장을 누르세요.` }); } else setMessage({ ok: false, text: result.message });
  });
  const rows = shown.rows.map((row) => { const cells = planCells(row, sources[row.key], year, today); return { row, cells, rate: planRate(row, cells) }; });
  const rated = rows.filter((r) => r.rate !== null);
  const late = rows.filter((r) => !isOff(r.row) && r.cells.some((c) => c.late)).length;
  const total = shown.rows.reduce((n, r) => n + (r.budget ?? 0), 0);
  return (
    <div className="space-y-4">
      <PageHead title="안전보건활동 세부추진계획" sub={saved ? `${year}년 ${shown.rows.length}개 · 모두 이룬 것 ${rated.filter((r) => r.rate === 100).length}개${late ? ` · 분기가 지났는데 실적이 없는 것 ${late}개` : ''}` : `${year}년 계획을 아직 저장하지 않았습니다`} actions={<>
        <nav aria-label="연도" className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5 text-sm">{years.map((n) => <Link key={n} href={`${PATH}?y=${n}`} aria-current={n === year ? 'true' : undefined} className={`inline-flex min-h-9 items-center rounded-lg px-3 ${n === year ? 'bg-stone-800 font-semibold text-white' : 'hover:bg-stone-100'}`}>{n}년</Link>)}</nav>
        <label className={`${secondaryButton} cursor-pointer focus-within:ring-2 focus-within:ring-orange-500`}><FileUp aria-hidden className="size-4" />한글 파일로 채우기<input type="file" accept=".hwpx" disabled={busy} className="sr-only" onChange={(e) => { load(e.target.files?.[0]); e.target.value = ''; }} /></label>
        {saved && !draft && <a href={`/print/safety?doc=goal-plan&y=${year}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />인쇄</a>}
        {!draft && <button type="button" onClick={() => { setDraft(plan); setMessage(null); }} className={secondaryButton}><Pencil aria-hidden className="size-4" />고치기</button>}
        {draft ? <><button type="button" onClick={() => { setDraft(null); setMessage(null); }} className={secondaryButton}>그만두기</button><button type="button" disabled={busy || draft.rows.some((r) => !r.title.trim())} onClick={() => save(draft)} className={primaryButton}><Check aria-hidden className="size-4" />{busy ? '저장 중…' : '저장'}</button></>
          : !saved && <button type="button" disabled={busy} onClick={() => save(plan)} className={primaryButton}><Check aria-hidden className="size-4" />{year}년 계획으로 저장</button>}</>} />
      {message && <p role={message.ok ? 'status' : 'alert'} className={`rounded-xl px-4 py-3 text-sm ${message.ok ? 'bg-green-50 text-green-900' : 'bg-red-50 text-red-800'}`}>{message.text}</p>}
      {!saved && !draft && <p className="rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-sm">보내 주신 별지 3의 항목, 분기 표시, 성과지표, 담당부서를 넣어 두었습니다. &lsquo;실적·부진사유&rsquo;까지 채우려면 <strong>한글 파일로 채우기</strong>를 눌러 그 파일을 고르세요.</p>}
      <section aria-label="세부추진계획" className="overflow-hidden rounded-2xl border border-stone-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-4 py-2.5 text-sm">
          {draft ? <label className="flex min-w-0 flex-1 items-center gap-2 font-medium"><span className="shrink-0">전사목표</span><input value={draft.aim} maxLength={200} onChange={(e) => setDraft({ ...draft, aim: e.target.value })} className={small} /></label> : <p><span className="text-stone-600">전사목표</span> <strong className="ml-1 text-base">{shown.aim}</strong></p>}
          <p className="flex flex-wrap gap-x-3 text-xs text-stone-600"><span>○ 계획</span><span className="font-semibold text-green-800">● 함</span><span className="font-semibold text-red-700">× 못 함·지남</span></p></div>
        <div className="overflow-x-auto"><table className="w-full min-w-[68rem] border-collapse text-sm">
          <thead><tr><th className={`${th} w-52`}>목표/세부추진계획</th>{QUARTERS.map((q) => <th key={q} className={`${th} ${draft ? 'w-24' : 'w-16'} !text-center`}>{q + 1}분기</th>)}<th className={`${th} w-36`}>성과지표</th><th className={`${th} w-24`}>담당부서</th><th className={`${th} w-24 !text-right`}>예산(만원)</th><th className={`${th} w-20 !text-right`}>달성율</th><th className={th}>실적·부진사유</th></tr></thead>
          <tbody>{rows.map(({ row: r, cells, rate }) => { const source = sources[r.key]; const own = r.key.startsWith('own-'); return (
            <tr key={r.key} className={isOff(r) && !draft ? 'text-stone-500' : ''}>
              <td className={td}>{draft ? <span className="flex items-center gap-1"><input value={r.title} maxLength={80} aria-label="추진계획 이름" onChange={(e) => change(r.key, { title: e.target.value })} className={small} /><button type="button" onClick={() => setDraft({ ...draft, rows: draft.rows.filter((x) => x.key !== r.key) })} aria-label={`${r.title || '새 항목'} 빼기`} className="grid size-8 shrink-0 place-items-center rounded-lg hover:bg-stone-100"><X aria-hidden className="size-4" /></button></span>
                : <><strong className="font-semibold">{r.title}</strong>{source ? <Link href={source.href} className="block text-xs text-stone-600 hover:underline">{source.counts ? `${source.label}에서 셈` : `${source.label}: 볼 수 있게 지정 필요`}</Link> : <span className="block text-xs text-stone-500">직접 적음</span>}</>}</td>
              {cells.map((c, q) => <td key={q} className={`${td} text-center ${c.late && !draft && !isOff(r) ? 'bg-red-50' : ''}`}>{draft ? (
                <span className="flex flex-col items-center gap-1"><label className="inline-flex min-h-8 items-center gap-1 text-xs"><input type="checkbox" checked={r.plan[q]} onChange={(e) => change(r.key, { plan: flip(r.plan, q, e.target.checked) })} aria-label={`${r.title} ${q + 1}분기 계획`} className="size-4 accent-orange-600" />계획</label>
                  <select value={r.actual[q]} onChange={(e) => change(r.key, { actual: flip(r.actual, q, e.target.value as Mark) })} aria-label={`${r.title} ${q + 1}분기 실적`} className="min-h-8 rounded-lg border border-stone-300 bg-white text-xs">{MARKS.map((m) => <option key={m} value={m}>{m || (source && !own ? '자동' : '-')}</option>)}</select></span>
              ) : <span className="block leading-tight"><span className="block h-5" aria-label={c.planned ? '계획' : undefined}>{c.planned ? '○' : ''}</span><span className={`block h-5 text-xs font-semibold ${c.mark === '함' ? 'text-green-800' : 'text-red-700'}`}>{c.mark === '함' ? `● ${c.count && !r.actual[q] ? `${c.count}번` : '함'}` : c.mark === '못 함' ? '× 못 함' : c.late && !isOff(r) ? '× 없음' : ''}</span></span>}</td>)}
              <td className={td}>{draft ? <input value={r.metric} maxLength={80} aria-label={`${r.title} 성과지표`} onChange={(e) => change(r.key, { metric: e.target.value })} className={small} /> : r.metric}</td>
              <td className={td}>{draft ? <input value={r.owner} maxLength={40} aria-label={`${r.title} 담당부서`} onChange={(e) => change(r.key, { owner: e.target.value })} className={small} /> : r.owner}</td>
              <td className={`${td} text-right tabular-nums`}>{draft ? <input type="number" min={0} value={r.budget ?? ''} aria-label={`${r.title} 예산`} onChange={(e) => change(r.key, { budget: e.target.value === '' ? null : Number(e.target.value) })} className={`${small} text-right`} /> : r.budget?.toLocaleString('ko-KR')}</td>
              <td className={`${td} text-right font-semibold tabular-nums`}>{isOff(r) ? <span className="text-xs font-normal">해당 없음</span> : rate === null || (year < 2027 && !cells.some((c) => c.mark)) ? '' : `${rate}%`}</td>
              <td className={td}>{draft ? <textarea value={r.remark} rows={2} maxLength={300} aria-label={`${r.title} 실적·부진사유`} onChange={(e) => change(r.key, { remark: e.target.value })} className={`${small} py-1.5`} /> : r.remark}</td>
            </tr>); })}</tbody>
          {total > 0 && !draft && <tfoot><tr><td colSpan={7} className="px-2 py-2 text-right font-semibold">예산 합계</td><td className="px-2 py-2 text-right font-semibold tabular-nums">{total.toLocaleString('ko-KR')}</td><td colSpan={2} /></tr></tfoot>}
        </table></div>
        {draft && <div className="px-4 py-3"><button type="button" onClick={() => setDraft({ ...draft, rows: [...draft.rows, { key: `own-${Date.now().toString(36)}`, title: '', plan: [false, false, false, false], actual: ['', '', '', ''], metric: '', owner: '', budget: null, remark: '' }] })} className={secondaryButton}><Plus aria-hidden className="size-4" />항목 더하기</button></div>}
      </section>
      <p className="text-xs text-stone-600">실적은 ERP에 마친 기록이 있으면 저절로 세고, 고치기에서 직접 적은 것이 먼저 나옵니다. 달성율은 계획한 분기 가운데 실적이 있는 분기의 비율입니다. 실적·부진사유를 &lsquo;해당 없음&rsquo;으로 시작하면 세지 않습니다.</p>
    </div>
  );
}
