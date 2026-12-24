import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { checkDef, checksOf } from '@/config/checks';
import { registerScreen } from '@/config/menu';
import { findRegister } from '@/config/registers';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { corpName } from '@/lib/doc-engine/render';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { byUrgency, checkOf, dayOf, fieldsOf, inPeriod, inState, isPeriod, isRegisterKey, isState, matchesText, PERIODS, showValue, STATES, workState } from '@/lib/work';
import { canSeeWork, readWork } from '@/lib/work-data';
import { cell, head, Paper } from '../../paper';

type Props = { params: Promise<{ menu: string }>; searchParams: Promise<{ id?: string; q?: string; state?: string; period?: string; o?: string; check?: string }> };
export const metadata: Metadata = { title: '출력 | 디엠 ERP' };

async function Sheet({ params, searchParams }: Props) {
  const { menu } = await params;
  const register = findRegister(menu);
  if (!register || !isRegisterKey(menu)) notFound();
  const user = await requireUser();
  const supabase = await createClient();
  if (user.role !== 'admin' || !(await canSeeWork(supabase, menu))) return <div className="p-8"><NoAccess /></div>;
  const query = await searchParams;
  const today = todayInSeoul();
  const landscape = query.o === 'l';
  const [all, staff, companies] = await Promise.all([readWork(supabase), supabase.from('employees').select('id, name'), supabase.from('company_profiles').select('legal_name, effective_from').is('deleted_at', null)]);
  const company = corpName(pickEffective(companies.data ?? [], today)?.legal_name ?? '');
  const people = new Map(staff.data?.map((p) => [p.id, p.name]));
  const title = registerScreen(menu)?.label ?? register.label;

  // 손으로 적는 빈 점검표. 그 항목의 칸만 나온다.
  const form = checksOf(menu).find((c) => c === query.check);
  if (form) {
    const def = checkDef(form);
    const lines = [def.title, ...(def.equipment ? ['설비'] : []), '예정일', ...def.fields.filter((f) => f.key !== 'cycle').map((f) => f.label), '다음 검사 예정일', '특이사항'];
    const hint = (label: string) => def.fields.find((f) => f.label === label);
    return (
      <Paper landscape={landscape}>
        <h1 className="mb-6 text-center text-2xl font-bold">{def.label} 기록표</h1>
        <table className="w-full border-collapse"><tbody>{lines.map((l) => { const f = hint(l); return <tr key={l}><th className={`${head} w-44`}>{l}</th><td className={`${cell} whitespace-pre-wrap ${f?.type === 'textarea' || l === '특이사항' ? 'h-24' : 'h-10'}`}>{f?.type === 'select' ? f.options?.map((o) => `☐ ${o}`).join('   ') : f?.type === 'textarea' ? String(def.defaults?.[f.key] ?? '').split('\n').map((x) => (f.key === 'items' && x ? `☐ ${x}` : x)).join('\n') : ''}</td></tr>; })}</tbody></table>
        <table className="ml-auto mt-8 border-collapse"><tbody><tr><th className={head}>점검한 사람</th><td className={`${cell} h-12 w-44 text-right align-bottom text-stone-500`}>(서명)</td><th className={head}>확인</th><td className={`${cell} h-12 w-44 text-right align-bottom text-stone-500`}>(서명)</td></tr></tbody></table>
        <p className="mt-6 text-right font-bold">{company}</p>
      </Paper>
    );
  }
  if (query.id) {
    const r = all.find((x) => x.id === query.id && x.menu === menu);
    if (!r) notFound();
    const names = String(r.data.attendees ?? '').split(/[,·\n]/).map((n) => n.trim()).filter(Boolean);
    const check = checkOf(r);
    const rows: [string, string][] = [
      [check ? checkDef(check).title : register.title, r.title], ...(register.due ? [[register.due, r.due_on ? formatDay(r.due_on) : ''] as [string, string]] : []),
      ...(r.equipment_id ? [['설비', all.find((e) => e.id === r.equipment_id)?.title ?? ''] as [string, string]] : []),
      ...fieldsOf(r.menu, check).filter((f) => f.key !== 'attendees' || !names.length).map((f): [string, string] => [f.label, showValue(f, r.data[f.key])]),
      ['담당', people.get(r.owner_id ?? '') ?? ''], ['특이사항', r.note],
      ['처리', r.status === '완료' ? `${formatDay(r.done_on!)} 완료 (${r.evidence}${r.evidence_note && ` · ${r.evidence_note}`})` : r.status],
    ];
    return (
      <Paper landscape={landscape}>
        <h1 className="mb-6 text-center text-2xl font-bold">{check ? checkDef(check).label : title}</h1>
        <table className="w-full border-collapse"><tbody>{rows.map(([k, v]) => <tr key={k}><th className={`${head} w-40`}>{k}</th><td className={`${cell} h-9 whitespace-pre-wrap`}>{v}</td></tr>)}</tbody></table>
        {names.length > 0 && (
          <><h2 className="mb-2 mt-6 font-bold">참석자 {names.length}명</h2>
            <table className="w-full table-fixed border-collapse"><thead><tr>{[0, 1].flatMap((n) => [<th key={`n${n}`} className={head}>이름</th>, <th key={`s${n}`} className={head}>서명</th>])}</tr></thead>
              <tbody>{Array.from({ length: Math.ceil(names.length / 2) }, (_, i) => <tr key={i}>{[0, 1].flatMap((n) => [<td key={`n${n}`} className={`${cell} h-10`}>{names[i * 2 + n]}</td>, <td key={`s${n}`} className={cell} />])}</tr>)}</tbody></table></>
        )}
        <p className="mt-10 text-right">출력일 {formatDay(today)}</p>
        <p className="mt-1 text-right font-bold">{company}</p>
      </Paper>
    );
  }
  const state = isState(query.state) ? query.state : undefined;
  const period = isPeriod(query.period) ? query.period : undefined;
  const q = (query.q ?? '').trim();
  const shown = all.filter((r) => r.menu === menu && inState(r, state, today, all) && inPeriod(dayOf(r), period, today) && matchesText(r, q)).sort(byUrgency);
  const isChecks = checksOf(menu).length > 0;
  // 비어 있는 열은 빼고, 세로에서는 앞의 몇 열만 넣는다. 더 보려면 가로로 바꾼다.
  const columns = isChecks ? [...new Map(checksOf(menu).flatMap((c) => checkDef(c).fields).filter((f) => ['agency', 'partner', 'person', 'on', 'result'].includes(f.key)).map((f) => [f.key, f])).values()] : register.fields;
  const fields = columns.filter((f) => !shown.length || shown.some((r) => showValue(f, r.data[f.key]))).slice(0, landscape ? 7 : 4);
  const [hasOwner, hasPaper] = [shown.some((r) => r.owner_id) && !register.person, shown.some((r) => r.paper !== '필요 없음')];
  const hasDue = register.due && shown.some((r) => r.due_on);
  const condition = [state && STATES[state], period && PERIODS[period], q && `'${q}'`].filter(Boolean).join(', ');
  return (
    <Paper landscape={landscape}>
      <h1 className="text-center text-2xl font-bold">{title} 관리대장</h1>
      <p className="mb-3 mt-4 flex justify-between"><span>{condition ? `조건: ${condition} · ` : ''}{shown.length}건</span><span>{company} · {formatDay(today)}</span></p>
      <table className="w-full border-collapse text-xs">
        <thead><tr><th className={head}>번호</th>{isChecks && <th className={head}>항목</th>}<th className={head}>{register.title}</th>{fields.map((f) => <th key={f.key} className={head}>{f.label}</th>)}{hasDue && <th className={head}>{register.due}</th>}{hasOwner && <th className={head}>담당</th>}<th className={head}>상태</th>{hasPaper && <th className={head}>서류 보관</th>}</tr></thead>
        <tbody>
          {shown.map((r, i) => (
            <tr key={r.id}><td className={cell}>{i + 1}</td>{isChecks && <td className={cell}>{((c) => c && checkDef(c).label)(checkOf(r))}</td>}<td className={cell}>{r.title}</td>{fields.map((f) => <td key={f.key} className={`${cell} whitespace-pre-wrap`}>{showValue(f, r.data[f.key])}</td>)}
              {hasDue && <td className={`${cell} whitespace-nowrap`}>{r.due_on}</td>}{hasOwner && <td className={`${cell} whitespace-nowrap`}>{people.get(r.owner_id ?? '')}</td>}<td className={`${cell} whitespace-nowrap`}>{workState(r, today)}</td>{hasPaper && <td className={cell}>{r.paper === '받을 예정' ? '받을 예정' : r.paper_place}</td>}</tr>
          ))}
        </tbody>
      </table>
      {shown.length === 0 && <p className="mt-6 text-center">조건에 맞는 기록이 없습니다.</p>}
    </Paper>
  );
}

export default function PrintWorkPage(props: Props) {
  return <Suspense fallback={<p className="p-8 text-sm">불러오는 중…</p>}><Sheet {...props} /></Suspense>;
}
