import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { metricOf, type DutyLevel } from '@/config/safety';
import { requireUser } from '@/lib/auth';
import { addDays, formatDay } from '@/lib/dates';
import { corpName } from '@/lib/doc-engine/render';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { planCells, planRate, planSources, QUARTERS, readPlan } from '@/lib/goal-plan';
import { readHolidays } from '@/lib/leave-data';
import { readOfficeDocs } from '@/lib/office-docs';
import { orgChart, readGoals, readOrg, readPolicy } from '@/lib/safety';
import { safetyPlan } from '@/lib/safety-plan';
import { readStaffOrder } from '@/lib/staff';
import { createClient } from '@/lib/supabase/server';
import { linesOf, linkedRisks } from '@/lib/tbm';
import { targetOf } from '@/lib/training';
import { readPeople, readTraining } from '@/lib/training-data';
import { isDay, weekday, weekOf } from '@/lib/views';
import { ofMenu } from '@/lib/work';
import { canSeeWork, readWork } from '@/lib/work-data';
import { cell, head, Paper } from '../paper';

export const metadata: Metadata = { title: '안전보건 서류 인쇄 | 디엠 ERP' };
type Params = Promise<{ doc?: string; y?: string; w?: string; o?: string }>;
const Missing = ({ children }: { children: string }) => <p className="p-8 text-sm">{children}</p>;
const name = (p: { name: string; position: string } | null) => (p ? `${p.name} ${p.position}`.trim() : '');

async function Sheet({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <div className="p-8"><NoAccess /></div>;
  const { doc, y, w, o } = await searchParams;
  const supabase = await createClient();
  const today = todayInSeoul();
  const landscape = o === 'l';
  const { data: companies } = await supabase.from('company_profiles').select('legal_name, ceo_name, effective_from').is('deleted_at', null);
  const profile = pickEffective(companies ?? [], today);
  const company = corpName(profile?.legal_name ?? '');
  const year = /^20\d\d$/.test(y ?? '') ? Number(y) : Number(today.slice(0, 4));

  if (doc === 'policy') {
    const saved = (await readOfficeDocs(supabase, 'policy'))[0];
    const policy = readPolicy(saved?.body);
    if (!policy) return <Missing>저장한 경영방침이 없습니다. 경영방침 화면에서 정하고 인쇄해 주세요.</Missing>;
    return (
      <Paper landscape={landscape}>
        <p className="pt-6 text-center text-lg font-semibold">{company}</p>
        <h1 className="mt-2 text-center text-[40px] font-extrabold leading-tight">안전보건 경영방침</h1>
        <p className={`mx-auto mt-6 max-w-[165mm] whitespace-pre-line text-[17px] ${policy.lead.length > 80 ? '' : 'text-center'}`}>{policy.lead}</p>
        <ol className="mt-6 border-y-2 border-black">{policy.items.map((item, i) => <li key={i} className={`flex gap-4 border-b border-stone-400 px-2 last:border-b-0 ${policy.items.length > 6 ? 'py-2.5' : 'py-4'}`}><span className="w-7 shrink-0 text-[20px] font-extrabold leading-7">{i + 1}</span><div>{item.title && <h2 className="text-[20px] font-bold">{item.title}</h2>}<p className="text-[16px] leading-7">{item.body}</p></div></li>)}</ol>
        <p className="mt-8 text-center text-[17px]">{formatDay(saved.effective_on).replace(/\(.*\)$/, '')}</p>
        <p className="mt-2 text-center text-[22px] font-bold">{company} 대표이사 {profile?.ceo_name} <span className="ml-3 text-[15px] font-normal text-stone-500">(서명)</span></p>
      </Paper>
    );
  }
  if (doc === 'goals') {
    const goals = readGoals((await readOfficeDocs(supabase, 'goals', year))[0]?.body);
    if (!goals.length) return <Missing>저장한 목표가 없습니다. 목표 화면에서 정하고 인쇄해 주세요.</Missing>;
    return (
      <Paper landscape={landscape}>
        <h1 className="mb-6 text-center text-[28px] font-extrabold">{year}년 안전보건 목표</h1>
        <table className="w-full border-collapse text-[15px]"><thead><tr><th className={`${head} w-14 whitespace-nowrap !text-center`}>번호</th><th className={head}>목표</th><th className={`${head} w-44`}>이룰 것</th><th className={`${head} w-32`}>담당</th></tr></thead>
          <tbody>{goals.map((g, i) => { const m = metricOf(g.key); return <tr key={g.key}><td className={`${cell} text-center`}>{i + 1}</td><td className={`${cell} font-semibold`}>{g.title}</td><td className={cell}>{m ? `${g.target}${m.unit}${m.way === 'least' && m.unit !== '%' ? ' 이상' : ''}` : g.text}</td><td className={cell}>{g.owner}</td></tr>; })}</tbody></table>
        <p className="mt-8 text-right font-bold">{company}</p>
      </Paper>
    );
  }
  if (doc === 'goal-plan') {
    const [docs, records, training, health] = await Promise.all([readOfficeDocs(supabase, 'goals', year), readWork(supabase), readTraining(supabase), canSeeWork(supabase, 'health-checks')]);
    const plan = readPlan((docs[0]?.body as { plan?: unknown } | null)?.plan);
    if (!plan) return <Missing>저장한 세부추진계획이 없습니다. 세부추진계획 화면에서 저장하고 인쇄해 주세요.</Missing>;
    const sources = planSources(records, training, year, health);
    const tight = '!px-1.5 !py-0.5';
    return (
      <Paper landscape={landscape}>
        <div className="mb-3 flex items-end justify-between gap-6"><div><p className="text-xs">{company} · {year}년</p><h1 className="text-[22px] font-extrabold">안전보건활동 목표/세부추진계획</h1><p className="mt-1">전사목표: <strong>{plan.aim}</strong></p></div>
          <table className="border-collapse text-center text-xs"><tbody><tr><th rowSpan={2} className={`${head} w-7 !text-center`}>결재</th>{['작성', '검토', '승인'].map((h) => <th key={h} className={`${head} w-20 !text-center`}>{h}</th>)}</tr><tr>{[1, 2, 3].map((n) => <td key={n} className={`${cell} h-12`} />)}</tr></tbody></table></div>
        <table className="w-full border-collapse text-[10.5px] leading-tight"><thead><tr><th rowSpan={2} className={`${head} ${tight}`}>목표/세부추진계획</th><th colSpan={5} className={`${head} ${tight} !text-center`}>추진일정</th><th rowSpan={2} className={`${head} ${tight}`}>성과지표</th><th rowSpan={2} className={`${head} ${tight}`}>담당부서</th><th rowSpan={2} className={`${head} ${tight}`}>예산(만원)</th><th rowSpan={2} className={`${head} ${tight}`}>달성율(%)</th><th rowSpan={2} className={`${head} ${tight} w-[26%]`}>실적·부진사유</th></tr><tr><th className={`${head} ${tight}`} />{QUARTERS.map((q) => <th key={q} className={`${head} ${tight} w-12 !text-center`}>{q + 1}분기</th>)}</tr></thead>
          {plan.rows.map((r) => { const cells = planCells(r, sources[r.key], year, today); const c = `${cell} ${tight}`; return (
            <tbody key={r.key} className="break-inside-avoid"><tr><td rowSpan={2} className={`${c} font-semibold`}>{r.title}</td><td className={`${c} w-10 text-center`}>계획</td>{cells.map((x, q) => <td key={q} className={`${c} text-center`}>{x.planned ? '○' : ''}</td>)}<td rowSpan={2} className={c}>{r.metric}</td><td rowSpan={2} className={`${c} whitespace-nowrap`}>{r.owner}</td><td rowSpan={2} className={`${c} text-right`}>{r.budget?.toLocaleString('ko-KR')}</td><td rowSpan={2} className={`${c} text-right`}>{planRate(r, cells)}</td><td rowSpan={2} className={c}>{r.remark}</td></tr>
              <tr><td className={`${c} text-center`}>실적</td>{cells.map((x, q) => <td key={q} className={`${c} h-[1.4em] text-center`}>{x.mark === '함' ? '●' : x.mark === '못 함' ? '×' : ''}</td>)}</tr></tbody>); })}</table>
      </Paper>
    );
  }
  if (doc === 'org') {
    const [docs, people, orders] = await Promise.all([readOfficeDocs(supabase, 'org'), readPeople(supabase), readOfficeDocs(supabase, 'staff-order')]);
    const org = readOrg(docs[0]?.body);
    const { ceo, officer, teams } = orgChart(org, people, readStaffOrder(orders[0]?.body), today);
    const box = 'rounded-lg border-2 border-black px-3 py-2 text-center';
    const level = (v: DutyLevel) => <td className={`${cell} text-center ${v === '책임' ? 'font-bold' : ''}`}>{v === '-' ? '' : v}</td>;
    return (
      <Paper landscape={landscape}>
        <h1 className="mb-5 text-center text-[26px] font-extrabold">안전보건 조직도와 업무분장</h1>
        <div className={`mx-auto w-64 ${box}`}><p className="text-xs">안전보건 총괄</p><p className="text-base font-bold">{name(ceo) || `${profile?.ceo_name ?? ''} 대표이사`}</p></div>
        <div className="mx-auto h-4 w-0.5 bg-black" /><div className={`mx-auto w-64 ${box}`}><p className="text-xs">안전보건 실무담당자</p><p className="text-base font-bold">{name(officer) || '(정하지 않음)'}</p></div><div className="mx-auto h-4 w-0.5 bg-black" />
        <div className="grid border-t-2 border-black pt-3" style={{ gridTemplateColumns: `repeat(${Math.max(1, Math.min(teams.length, landscape ? 8 : 4))}, minmax(0, 1fr))`, gap: '8px' }}>{teams.map((t) => <div key={t.department} className={box}><p className="text-xs">{t.head ? `${t.department} 관리감독자` : t.department}</p><p className="font-bold">{name(t.head)}</p>{t.duty && <p className="text-[11px]">{t.duty}</p>}<p className="mt-1 text-[11px]">{t.members.map((m) => m.name).join(', ')}</p></div>)}</div>
        <table className="mt-6 w-full border-collapse"><thead><tr><th className={head}>업무</th>{['대표이사', '실무담당자', '관리감독자', '직원'].map((h) => <th key={h} className={`${head} w-20 !text-center`}>{h}</th>)}<th className={head}>하는 때</th></tr></thead><tbody>{org.duties.map((d) => <tr key={d.task}><td className={`${cell} font-semibold`}>{d.task}</td>{level(d.ceo)}{level(d.officer)}{level(d.supervisor)}{level(d.staff)}<td className={cell}>{d.when}</td></tr>)}</tbody></table>
        <p className="mt-3 text-xs">책임: 끝까지 챙김 · 실행: 직접 함 · 확인: 결과를 봄 · 참여: 함께함</p>
        <p className="mt-4 text-right font-bold">{company} · {formatDay(docs[0]?.effective_on ?? today)}</p>
      </Paper>
    );
  }
  if (doc === 'plan') {
    const [records, training] = await Promise.all([readWork(supabase), readTraining(supabase)]);
    const months = safetyPlan({ records, training, year, today });
    return (
      <Paper landscape={landscape}>
        <h1 className="mb-4 text-center text-[24px] font-extrabold">{year}년 안전보건 연간계획</h1>
        <table className="w-full border-collapse text-xs"><thead><tr><th className={`${head} w-12`}>월</th><th className={head}>할 일</th><th className={`${head} w-40`}>구분</th><th className={`${head} w-36`}>때</th><th className={`${head} w-16`}>상태</th></tr></thead>
          <tbody>{months.flatMap((m) => (m.items.length ? m.items : [null]).map((i, n) => <tr key={`${m.month}-${n}`}><td className={`${cell} text-center font-semibold`}>{n === 0 ? `${m.month}월` : ''}</td><td className={cell}>{i?.title}</td><td className={cell}>{i?.kind}</td><td className={cell}>{i?.when}</td><td className={cell}>{i?.state}</td></tr>))}</tbody></table>
        <p className="mt-6 text-right font-bold">{company}</p>
      </Paper>
    );
  }
  // 주간 TBM 실시일지. 앞에 날마다의 작업과 위험요인, 뒤에 서명란을 둔다.
  const from = isDay(w) ? w : today;
  const [records, people] = await Promise.all([readWork(supabase), readPeople(supabase)]);
  const week = weekOf(ofMenu(records, 'tbm'), from);
  const off = new Map((await readHolidays(supabase, week.from, addDays(week.from, 6))).map((h) => [h.day, h.name]));
  const written = [...new Set(week.days.flatMap((d) => d.records).flatMap((r) => String(r.data.attendees ?? '').split(/[,·\n]/)).map((n) => n.trim()).filter(Boolean))];
  const names = written.length ? written : people.filter((p) => p.hired_on <= week.to && (!p.left_on || p.left_on >= week.from) && targetOf(p).work_kind === '현장직').map((p) => p.name);
  const dayName = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8))}(${['일', '월', '화', '수', '목', '금', '토'][weekday(d)]})`;
  const mine = (d: (typeof week.days)[number], key: string) => d.records.map((r) => String(r.data[key] ?? '')).filter(Boolean).join('\n');
  return (
    <Paper landscape={landscape}>
      <div className="mb-3 flex items-end justify-between"><h1 className="text-[22px] font-extrabold">주간 TBM 실시일지</h1><p>{formatDay(week.from)} ~ {formatDay(week.to)}</p></div>
      <table className="w-full table-fixed border-collapse text-[11px] leading-snug"><thead><tr><th className={`${head} w-[7%]`}>날짜</th><th className={`${head} w-[14%]`}>주제</th><th className={`${head} w-[16%]`}>위험요인</th><th className={`${head} w-[22%]`}>예방대책</th><th className={`${head} w-[23%]`}>당일 확인사항</th><th className={head}>오늘 작업·새로 찾은 위험</th></tr></thead>
        <tbody>{week.days.map((d) => <tr key={d.day}><td className={`${cell} text-center font-semibold`}>{dayName(d.day)}</td><td className={`${cell} h-14`}>{d.records.length ? d.records.map((r) => <p key={r.id}><span className="block text-stone-600">{r.data.category}</span><strong>{r.title}</strong></p>) : off.get(d.day)}</td><td className={`${cell} whitespace-pre-wrap`}>{[mine(d, 'hazard'), ...d.records.flatMap((r) => linkedRisks(r, records)).map((l) => `[${l.label}] ${l.text}`)].filter(Boolean).join('\n')}</td><td className={cell}>{linesOf(mine(d, 'action')).map((l, i) => <p key={i}>· {l}</p>)}</td><td className={cell}>{linesOf(mine(d, 'checks')).map((l, i) => <p key={i}>□ {l}</p>)}</td><td className={`${cell} whitespace-pre-wrap`}>{[mine(d, 'today'), mine(d, 'found')].filter(Boolean).join('\n')}</td></tr>)}</tbody></table>
      <h2 className="mb-1.5 mt-4 font-bold">참석자 서명 <span className="font-normal">(빠진 날은 까닭을 적습니다)</span></h2>
      <table className="w-full table-fixed border-collapse text-xs"><thead><tr><th className={`${head} w-24`}>이름</th>{week.days.map((d) => <th key={d.day} className={`${head} !text-center`}>{dayName(d.day)}</th>)}</tr></thead>
        <tbody>{(names.length ? names : Array.from({ length: 6 }, () => '')).map((n, i) => <tr key={`${n}-${i}`}><td className={`${cell} h-8 font-semibold`}>{n}</td>{week.days.map((d) => <td key={d.day} className={`${cell} ${off.has(d.day) ? 'bg-stone-100 text-center' : ''}`}>{off.has(d.day) ? '쉼' : ''}</td>)}</tr>)}</tbody></table>
      <div className="mt-4 flex items-center justify-between"><strong>{company}</strong><table className="border-collapse text-xs"><tbody><tr><th className={head}>실시한 사람</th><td className={`${cell} h-9 w-32 text-right align-bottom text-stone-500`}>(서명)</td><th className={head}>확인</th><td className={`${cell} w-32 text-right align-bottom text-stone-500`}>(서명)</td></tr></tbody></table></div>
    </Paper>
  );
}
export default function PrintSafetyPage(props: { searchParams: Params }) { return <Suspense fallback={<p className="p-8 text-sm">불러오는 중…</p>}><Sheet {...props} /></Suspense>; }
