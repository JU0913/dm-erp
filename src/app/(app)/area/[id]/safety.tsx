// 안전보건 현황. 체계도의 12개 업무가 지금 어떤 상태인지 한 화면에 놓는다.
import { ArrowRight, Printer } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/split-view';
import { SAFETY_MAP, type SafetyKey } from '@/config/safety';
import { isBad } from '@/lib/checks';
import { addDays } from '@/lib/dates';
import { readOfficeDocs } from '@/lib/office-docs';
import { flowOf, goalState, orgChart, readGoals, readings, readOrg, readPolicy, riskSteps, stepState } from '@/lib/safety';
import { readGoalInput } from '@/lib/safety-data';
import { readStaffOrder } from '@/lib/staff';
import type { createClient } from '@/lib/supabase/server';
import { isClosed, needsAction, ofMenu, type WorkRecord } from '@/lib/work';

type State = { text: string; badge: string; tone: '완료' | '예정' | '조치 필요' | '종료' };
const ok = (text: string, badge = '정상'): State => ({ text, badge, tone: '완료' });
const warn = (text: string, badge: string): State => ({ text, badge, tone: '예정' });
const bad = (text: string, badge: string): State => ({ text, badge, tone: '조치 필요' });
const none = (text: string): State => ({ text, badge: '시작 전', tone: '종료' });

export async function SafetyBoard({ supabase, records, today, late }: { supabase: Awaited<ReturnType<typeof createClient>>; records: WorkRecord[]; today: string; /** 기한이 지난 안전보건 일 */ late: number }) {
  const year = Number(today.slice(0, 4));
  const [input, policy, goalDocs, nextGoals, org, order, contacts] = await Promise.all([
    readGoalInput(supabase, records, year, today), readOfficeDocs(supabase, 'policy'), readOfficeDocs(supabase, 'goals', year), readOfficeDocs(supabase, 'goals', year + 1), readOfficeDocs(supabase, 'org'), readOfficeDocs(supabase, 'staff-order'),
    supabase.from('posting_docs').select('id').eq('key', 'contacts').is('deleted_at', null).maybeSingle(),
  ]);
  const values = readings(input);
  const goals = readGoals(goalDocs[0]?.body);
  const met = goals.filter((g) => goalState(g, values[g.key as keyof typeof values], true).met).length;
  const chart = orgChart(readOrg(org[0]?.body), input.people, readStaffOrder(order[0]?.body), today);
  const heads = chart.teams.filter((t) => t.head).length;
  const steps = riskSteps(records, year);
  const step = steps.find((s) => stepState(s) !== 'done');
  const at = step ? steps.indexOf(step) + 1 : 5;
  const live = (...menus: Parameters<typeof ofMenu> extends [unknown, ...infer M] ? M : never) => ofMenu(records, ...menus).filter((r) => !isClosed(r));
  const thisYear = (r: WorkRecord) => (r.done_on ?? r.due_on ?? '').startsWith(String(year));
  const month = (menu: 'tbm' | 'patrol') => ofMenu(records, menu).filter((r) => r.due_on?.startsWith(today.slice(0, 7)));
  const high = live('risk-assessments').filter((r) => r.data.level === '높음' && !records.some((a) => a.source_id === r.id && isClosed(a))).length;
  const tbm = month('tbm');
  const missed = tbm.filter((r) => !isClosed(r) && r.due_on! < today).length;
  const flagged = ofMenu(records, 'patrol', 'equipment-checks').filter((r) => needsAction(r, records)).length;
  const equipment = live('equipment').length;
  const rows = input.checks.filter((c) => c.group === 'facility');
  const [expired, soon] = [rows.filter((c) => c.next && c.next < today).length + rows.filter(isBad).length, rows.filter((c) => c.next && c.next >= today && c.next <= addDays(today, 30)).length];
  const care = input.checks.filter((c) => c.group === 'safety' && !c.hidden && c.next);
  const careLate = care.filter((c) => c.next! < today).length;
  const careSoon = care.filter((c) => c.next! >= today && c.next! <= addDays(today, 30)).length;
  const near = live('near-miss').length;
  const opinions = live('opinions').length;
  const drills = ofMenu(records, 'emergency').filter((r) => isClosed(r) && thisYear(r)).length;
  const actions = ofMenu(records, 'risk-actions').filter(thisYear);
  const { training } = input;
  const states: Record<SafetyKey, State> = {
    policy: !readPolicy(policy[0]?.body) ? warn('경영방침을 정해 주세요', '방침 없음') : !goals.length ? warn(`${year}년 목표가 없습니다`, '목표 정하기') : today.slice(5, 7) === '12' && !nextGoals.length ? warn(`목표 ${goals.length}개 중 ${met}개 달성`, `${year + 1}년 목표 정하기`) : ok(`목표 ${goals.length}개 중 ${met}개 달성`),
    org: !chart.officer ? warn(heads ? `관리감독자 ${heads}명` : '담당자를 정해 주세요', '실무담당자 없음') : ok(`담당자 ${heads + 1}명 지정`),
    training: !training.total ? none('올해 센 교육이 없습니다') : training.done < training.total ? warn(`${training.done} / ${training.total}명 이수`, `${training.total - training.done}명 남음`) : ok('모두 이수'),
    join: opinions ? warn(`답할 의견 ${opinions}건`, `${opinions}건`) : values.opinions.value ? ok(`올해 ${values.opinions.value}번`) : none('아직 적은 의견이 없습니다'),
    risk: high ? bad(`${at}단계 ${step?.label ?? '마침'}`, `높음 ${high}건`) : steps.every((s) => stepState(s) === 'todo') ? none('올해 평가를 시작해 주세요') : step ? warn(`${at}단계 ${step.label}`, '진행 중') : ok('다섯 단계 모두 마침'),
    patrol: !tbm.length && !month('patrol').length ? none('이번 달 기록이 없습니다') : flagged ? bad(`이번 달 TBM ${tbm.filter(isClosed).length} / ${tbm.length}일`, `조치 필요 ${flagged}건`) : missed ? warn(`이번 달 TBM ${tbm.filter(isClosed).length} / ${tbm.length}일`, `확인 전 ${missed}일`) : ok(`이번 달 TBM ${tbm.filter(isClosed).length} / ${tbm.length}일`),
    equipment: expired ? bad(`설비 ${equipment}대`, `확인할 검사 ${expired}건`) : soon ? warn(`설비 ${equipment}대`, `30일 안 ${soon}건`) : equipment ? ok(`설비 ${equipment}대`) : none('설비를 등록해 주세요'),
    health: careLate ? bad(values.health.value === null ? '검진·측정' : `검진 ${values.health.note}`, `기한 지남 ${careLate}건`) : careSoon ? warn(values.health.value === null ? '검진·측정' : `검진 ${values.health.note}`, `30일 안 ${careSoon}건`) : care.length ? ok(values.health.value === null ? '검진·측정 기한 안' : `검진 ${values.health.note}`) : none('검진과 측정 기한을 적어 주세요'),
    accident: near ? warn(`올해 산업재해 ${input.accidents}건`, `처리 중 아차사고 ${near}건`) : input.accidents ? bad(`올해 산업재해 ${input.accidents}건`, `${input.accidents}건`) : ok('올해 산업재해 0건'),
    emergency: !contacts.data ? warn(drills ? `올해 훈련 ${drills}번` : '비상연락망을 만들어 주세요', '연락망 없음') : drills ? ok(`올해 훈련 ${drills}번`) : warn('올해 훈련 기록이 없습니다', '훈련 전'),
    contractor: live('contractors').some((r) => !r.data.on) ? warn(`외주업체 ${live('contractors').length}곳`, '안전정보 알리기') : live('contractors').length ? ok(`외주업체 ${live('contractors').length}곳`) : none('적은 외주업체가 없습니다'),
    review: late ? bad(`개선 ${actions.filter(isClosed).length} / ${actions.length}건 완료`, `늦은 일 ${late}건`) : actions.length ? ok(`개선 ${actions.filter(isClosed).length} / ${actions.length}건 완료`) : ok('늦은 일이 없습니다'),
  };
  return (
    <div className="space-y-4 fit:flex fit:min-h-0 fit:flex-1 fit:flex-col fit:space-y-0 fit:gap-2.5">
      <div className="grid gap-4 md:grid-cols-3 fit:min-h-0 fit:flex-1 fit:gap-3">
        {SAFETY_MAP.map((g, column) => (
          <section key={g.title} aria-label={g.title} className="flex min-w-0 flex-col gap-2 fit:min-h-0"><h2 className="rounded-xl bg-stone-800 px-4 py-2 font-semibold text-white fit:py-1.5">{g.title}</h2>
            {g.items.map((item, row) => { const s = states[item.key]; return (
              <div key={item.key} className="relative flex min-h-0 flex-1 flex-col justify-between gap-1 overflow-hidden rounded-2xl border border-stone-200 bg-white px-4 py-3 hover:border-orange-400 fit:py-1.5">
                <div className="flex items-center gap-2"><span aria-hidden className="text-xs font-bold tabular-nums text-orange-700">{String(column * 4 + row + 1).padStart(2, '0')}</span><h3 className="min-w-0 flex-1 truncate font-bold"><Link href={item.links[0].href} className="after:absolute after:inset-0">{item.label}</Link></h3><Badge tone={s.tone}>{s.badge}</Badge></div>
                <p className="truncate font-semibold text-stone-800 fit:text-sm">{s.text}</p>
                <ul className="relative flex flex-wrap gap-1 fit:h-6 fit:overflow-hidden">{item.links.map((l) => <li key={l.href}><Link href={l.href} className="inline-flex min-h-8 items-center rounded-md bg-stone-100 px-2 text-xs text-stone-700 hover:bg-orange-100 fit:min-h-6">{l.label}</Link></li>)}</ul>
              </div>); })}
          </section>))}
      </div>
      <section aria-label="위험을 개선까지 잇기" className="shrink-0 rounded-2xl border border-stone-200 bg-white px-4 py-3 fit:py-2"><h2 className="mb-2 text-sm font-semibold fit:sr-only">찾은 위험이 개선까지 이어지는지</h2>
        <ol className="grid grid-cols-1 gap-1.5 text-sm sm:grid-cols-5">{flowOf(records, year).map((f, i) => <li key={f.label} className="flex items-center gap-1.5">{i > 0 && <ArrowRight aria-hidden className="hidden size-4 shrink-0 text-stone-500 sm:block" />}<Link href={f.href} className="flex min-h-11 flex-1 items-center gap-2 rounded-xl border border-stone-200 bg-stone-50 px-3 hover:border-orange-400"><span className="min-w-0 flex-1"><strong className="block truncate">{f.label}</strong><span className="block truncate text-xs text-stone-600">{f.left ? `조치 안 만든 것 ${f.left}건` : f.note}</span></span><strong className="tabular-nums text-orange-700">{f.value}건</strong></Link></li>)}</ol></section>
    </div>
  );
}
export const SafetyActions = () => <><Link href="/checks?g=safety" className="inline-flex min-h-10 items-center rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-50">검사·점검 현황</Link><a href="/print/checks?g=safety" target="_blank" className="inline-flex min-h-10 items-center gap-1.5 rounded-xl border border-stone-300 bg-white px-4 text-sm font-medium hover:bg-stone-50"><Printer aria-hidden className="size-4" />현황 인쇄</a></>;
