import 'server-only';
import type { BarRow, Metric } from '@/components/ui/board';
import { allMenuItems, registersOf } from '@/config/menu';
import { registerPath, REGISTERS, type RegisterKey } from '@/config/registers';
import { readAccidentYears } from '@/lib/accident-data';
import { CORP_PAPERS } from '@/lib/corp-papers';
import { addDays, addMonths } from '@/lib/dates';
import { contractState, readContracts } from '@/lib/hr-data';
import { CODE_LABEL, FIRST_YEAR, formatDays, grantTotal, isEmployed, isExempt, summarize } from '@/lib/leave';
import { readEarlyLeaveDays, readEmployees, readEntries, readGrants, readHolidays } from '@/lib/leave-data';
import { monthOf, monthRate, pickItems, progressOfMenus, deptOf } from '@/lib/office';
import type { createClient } from '@/lib/supabase/server';
import type { Board } from '@/lib/tasks';
import { yearGroups } from '@/lib/training';
import { readTraining } from '@/lib/training-data';
import { canSeeWork } from '@/lib/work-data';
import { postingRows } from '@/lib/postings';
import { inState, isClosed, needsAction, ofMenu, sum, workHref, type WorkRecord } from '@/lib/work';

type Client = Awaited<ReturnType<typeof createClient>>;
type Context = { supabase: Client; today: string; board: Board; records: WorkRecord[] };
type Check = { key: string; href: string; title: string; sub?: string; right?: string; badge?: string };
export type DeptView = { metrics: Metric[]; /** 부서마다 다른 현황. */ special?: { title: string; note?: string; rows: BarRow[]; empty: string; href: string }; checks: Check[] };

const path = (key: RegisterKey, state?: string) => `${registerPath(key)}${state ? `?state=${state}` : ''}`;
const plural = (n: number, unit = '건') => `${n.toLocaleString('ko-KR')}${unit}`;
/** 만원 단위로 짧게. */
const short = (n: number) => Math.round(n / 10_000).toLocaleString('ko-KR');
const LOCKED = { value: '-', note: '볼 수 있게 지정 필요', href: '/settings/users' } as const;
const soon = (records: WorkRecord[], today: string, days: number) => records.filter((r) => !isClosed(r) && r.due_on && r.due_on <= addDays(today, days));

/** 올해 교육을 아직 못 마친 사람. 현황판과 인사 화면이 같은 숫자를 쓴다. */
async function untrained({ supabase, today }: Context) {
  const { courses, people, sessions } = await readTraining(supabase);
  const year = Math.max(FIRST_YEAR, Number(today.slice(0, 4)));
  const rows = courses.filter((c) => c.is_active && c.cycle !== 'event').flatMap((course) => {
    const groups = yearGroups(course, people, sessions, year, today);
    const now = course.cycle === 'half' ? groups.filter((g) => g.period.to >= today).slice(0, 1) : groups;
    const all = now.flatMap((g) => g.rows);
    return all.length ? [{ code: course.code, name: course.name, total: all.length, done: all.filter((r) => r.done).length, ids: all.filter((r) => !r.done).map((r) => r.person.id) }] : [];
  });
  return { year, rows, people: new Set(rows.flatMap((r) => r.ids)).size };
}

async function legal({ supabase, today, records }: Context): Promise<DeptView> {
  const [{ data: papers }, { data: company }] = await Promise.all([
    supabase.from('corp_papers').select('kind').is('deleted_at', null), supabase.from('company_profiles').select('ceo_name, biz_no, hq_address').is('deleted_at', null).lte('effective_from', today).order('effective_from', { ascending: false }).limit(1).maybeSingle(),
  ]);
  const have = new Set(papers?.map((p) => p.kind));
  const contracts = ofMenu(records, 'contracts').filter((r) => !isClosed(r));
  const officers = soon(ofMenu(records, 'officers'), today, 90);
  const permits = ofMenu(records, 'permits').filter((r) => !isClosed(r));
  const blank = company ? ([['대표자', company.ceo_name], ['사업자등록번호', company.biz_no], ['본점 주소', company.hq_address]] as const).filter(([, v]) => !v).map(([k]) => k) : [];
  return {
    metrics: [
      { label: '법인 필수서류', value: `${have.size}/${CORP_PAPERS.length}`, note: have.size === CORP_PAPERS.length ? '모두 올림' : '정관, 등록증, 등기부등본', href: '/corp/papers' },
      { label: '진행 중 계약', value: contracts.length, unit: '건', href: path('contracts', 'open') },
      { label: '60일 안 계약 만료', value: soon(contracts, today, 60).length, unit: '건', alert: true, href: path('contracts', 'open') },
      { label: '90일 안 임원 임기 만료', value: officers.length, unit: '명', alert: true, href: path('officers', 'open') },
      { label: '인허가·증명서', value: permits.length, unit: '건', href: path('permits', 'open') },
    ],
    special: { title: '계약 종류', empty: '등록한 계약이 없습니다.', href: path('contracts'), rows: REGISTERS.contracts.fields[0].options!.map((type) => ({ type, n: contracts.filter((c) => c.data.type === type).length })).filter((x) => x.n)
      .map(({ type, n }) => ({ key: type, label: type, text: plural(n), percent: (n / contracts.length) * 100, href: `${path('contracts')}?q=${encodeURIComponent(type)}` })) },
    checks: [
      ...CORP_PAPERS.filter((p) => !have.has(p.key)).map((p) => ({ key: p.key, href: `/corp/papers?kind=${p.key}`, title: `${p.label} 파일이 없습니다`, badge: '입력 필요' })),
      ...(blank.length ? [{ key: 'profile', href: '/corp/profile', title: '법인정보에 빈칸이 있습니다', sub: blank.join(', '), badge: '입력 필요' }] : []),
    ],
  };
}

async function hr(ctx: Context): Promise<DeptView> {
  const { supabase, today } = ctx;
  const year = Math.max(FIRST_YEAR, Number(today.slice(0, 4)));
  const month = today.slice(0, 7);
  const [staff, entries, holidayRows, grants, early, contracts, training] = await Promise.all([
    readEmployees(supabase, today < `${year}-01-01` ? today : `${year}-01-01`, `${year}-12-31`), readEntries(supabase, `${year}-01-01`, `${year}-12-31`), readHolidays(supabase, `${year}-01-01`, `${year}-12-31`),
    readGrants(supabase, year), readEarlyLeaveDays(supabase, year), readContracts(supabase), untrained(ctx),
  ]);
  const holidays = new Set(holidayRows.map((h) => h.day));
  const working = staff.filter((e) => isEmployed(e, today));
  const names = new Map(staff.map((e) => [e.id, e.name]));
  const todayOff = entries.filter((e) => e.work_date === today && ['연', '반', '공', '조', '퇴', '결'].includes(e.code));
  const late = entries.filter((e) => e.work_date.startsWith(month) && ['지', '결'].includes(e.code));
  const targets = working.filter((e) => !isExempt(e));
  const missing = contracts?.filter((c) => (!c.employee.left_on || c.employee.left_on >= today) && contractState(c, today) === '계약서 없음') ?? [];
  const y = `?y=${Math.max(FIRST_YEAR, Number(month.slice(0, 4)))}`;
  return {
    metrics: [
      { label: '재직 인원', value: working.length, unit: '명', href: '/hr/employees' },
      { label: '오늘 휴가·조퇴', value: todayOff.length, unit: '명', note: todayOff.map((e) => `${names.get(e.employee_id)} ${CODE_LABEL[e.code]}`).join(', ') || undefined, href: '/hr/leave' },
      { label: '이번 달 지각·결근', value: late.length, unit: '건', alert: true, href: '/hr/leave' },
      contracts ? { label: '근로계약서 없음', value: missing.length, unit: '명', alert: true, href: '/hr/papers?f=none' } : { label: '근로계약서 없음', ...LOCKED },
      { label: `${training.year}년 교육 미이수`, value: training.people, unit: '명', href: '/training' },
    ],
    special: {
      title: '연차 사용 현황', note: `${year}년`, href: `/hr/leave/balance${y}`, empty: '등록한 직원이 없습니다.',
      rows: targets.map((e) => {
        const grant = grants.get(e.id);
        const { used } = summarize(entries.filter((x) => x.employee_id === e.id), holidays, early, today);
        const total = grant ? grantTotal(grant) : 0;
        return { key: e.id, label: e.name, text: grant ? `${formatDays(used)} / ${formatDays(total)}` : '부여 전', percent: total ? (used / total) * 100 : 0, href: `/hr/leave/balance${y}&id=${e.id}` };
      }),
    },
    checks: [
      ...training.rows.filter((r) => r.done < r.total).map((r) => ({ key: r.code, href: `/training?id=${r.code}`, title: r.name, sub: '법정의무교육', right: `${r.total - r.done}명 남음` })),
      ...missing.slice(0, 5).map((m) => ({ key: m.employee.id, href: `/hr/employees?id=${m.employee.id}&tab=papers`, title: `${m.employee.name} 근로계약서 기록 없음`, badge: '입력 필요' })),
    ],
  };
}

async function finance({ supabase, today, records }: Context): Promise<DeptView> {
  const month = today.slice(0, 7);
  const trade = ofMenu(records, 'sales');
  const of = (type: string, m: string) => sum(trade.filter((r) => r.data.type === type && monthOf(r) === m));
  const unpaid = trade.filter((r) => r.data.type === '매출' && !isClosed(r));
  const months = Array.from({ length: 6 }, (_, i) => addMonths(`${month}-01`, -i).slice(0, 7));
  const top = Math.max(1, ...months.flatMap((m) => [of('매출', m), of('매입', m)]));
  const taxes = soon(ofMenu(records, 'taxes'), today, 30);
  const cards = soon(ofMenu(records, 'cards'), today, 60);
  const invoices = trade.filter((r) => r.data.invoice === '아직');
  const showMoney = await canSeeWork(supabase, 'director-money');
  const advance = ofMenu(records, 'director-money').filter((r) => r.data.type === '가지급금' && !isClosed(r));
  return {
    metrics: [
      { label: '이번 달 매출', value: of('매출', month), unit: '원', href: `${path('sales')}?period=month&q=${encodeURIComponent('매출')}` },
      { label: '이번 달 매입', value: of('매입', month), unit: '원', href: `${path('sales')}?period=month&q=${encodeURIComponent('매입')}` },
      { label: '미수금', value: sum(unpaid), unit: '원', note: plural(unpaid.length), alert: true, href: `${path('sales')}?state=open&q=${encodeURIComponent('매출')}` },
      { label: '월 고정비', value: sum(ofMenu(records, 'fixed-costs').filter((r) => !isClosed(r))), unit: '원', href: path('fixed-costs', 'open') },
      { label: '30일 안 세금 신고', value: taxes.length, unit: '건', alert: true, href: path('taxes', 'open') },
      showMoney ? { label: '미정산 가지급금', value: sum(advance), unit: '원', href: path('director-money', 'open') } : { label: '미정산 가지급금', ...LOCKED },
    ],
    special: { title: '월별 매출·매입', note: '최근 6개월, 만원', href: path('sales'), empty: '아직 등록한 매입·매출이 없습니다.',
      rows: trade.length ? months.map((m) => ({ key: m, label: `${Number(m.slice(5))}월`, text: `매출 ${short(of('매출', m))}`, percent: (of('매출', m) / top) * 100, second: { text: `매입 ${short(of('매입', m))}`, percent: (of('매입', m) / top) * 100 }, href: path('sales') })) : [] },
    checks: [
      ...invoices.slice(0, 5).map((r) => ({ key: r.id, href: workHref(r), title: `${r.title} 세금계산서`, sub: String(r.data.partner ?? ''), badge: '확인 필요' })),
      ...cards.map((r) => ({ key: r.id, href: workHref(r), title: `${r.title} 카드 유효기간`, right: r.due_on ?? undefined })),
    ],
  };
}

async function repair(ctx: Context): Promise<DeptView> {
  const { supabase, today, records } = ctx;
  const month = today.slice(0, 7);
  const [years, training] = await Promise.all([readAccidentYears(supabase), untrained(ctx)]);
  const flagged = records.filter((r) => needsAction(r, records));
  const legalDue = records.filter((r) => ['inspections', 'fire-electric', 'air-measure', 'air-facility', 'work-environment', 'waste'].includes(r.menu) && inState(r, 'soon', today, records)).length;
  const open = ofMenu(records, 'risk-actions').filter((r) => !isClosed(r));
  const tbm = ofMenu(records, 'tbm').filter((r) => r.status === '완료' && r.done_on!.startsWith(month)).length;
  const equipment = ofMenu(records, 'equipment').filter((r) => !isClosed(r));
  // 분야별로 묶어 진행을 보여준다. 안전보건은 그 안의 분야로, 나머지는 큰 분야로 묶는다.
  const areas = new Map<string, RegisterKey[]>();
  for (const s of allMenuItems.filter((x) => x.group?.id === 'repair' && x.id in REGISTERS)) {
    const [first, second] = s.trail;
    const name = first?.id === 'safety' ? second?.label ?? s.label : first?.label ?? s.label;
    areas.set(name, [...(areas.get(name) ?? []), s.id as RegisterKey]);
  }
  const trained = training.rows.reduce((a, r) => [a[0] + r.done, a[1] + r.total], [0, 0]);
  const rows: BarRow[] = [...areas].flatMap(([name, menus]) => {
    const p = progressOfMenus(records, menus);
    const at = menus.find((m) => ofMenu(records, m).some((r) => !isClosed(r) && r.status !== '사용 중')) ?? menus[0];
    return p.total && name !== '교육관리' ? [{ key: name, label: name, text: `${p.done} / ${p.total}건`, percent: p.percent, href: path(at, 'open') }] : [];
  });
  if (trained[1]) rows.push({ key: 'training', label: `교육관리 (${training.year}년)`, text: `${trained[0]} / ${trained[1]}명`, percent: (trained[0] / trained[1]) * 100, href: '/training' });
  return {
    metrics: [
      { label: '조치 필요', value: flagged.length, unit: '건', alert: true, note: '점검에서 발견', href: '/work?dept=repair&state=action' },
      { label: '개선조치 진행 중', value: open.length, unit: '건', href: path('risk-actions', 'open') },
      { label: '이번 달 TBM', value: tbm, unit: '회', note: '완료한 것만', href: `${path('tbm', 'done')}&period=month` },
      { label: '30일 안 법정 기한', value: legalDue, unit: '건', alert: true, note: '검사·측정·환경', href: '/work?dept=repair&state=soon' },
      { label: `${training.year}년 교육 미이수`, value: training.people, unit: '명', href: '/training' },
      { label: '올해 산업재해', value: years.get(Number(today.slice(0, 4))) ?? 0, unit: '건', alert: true, href: '/safety/accidents' },
    ],
    special: { title: '분야별 진행', note: '완료 / 전체', href: '/work?dept=repair', empty: '아직 등록한 업무가 없습니다.', rows },
    checks: [
      ...flagged.slice(0, 6).map((r) => ({ key: r.id, href: workHref(r), title: r.title, sub: String(r.data.hazard ?? '') || undefined, badge: '조치 필요' })),
      ...(equipment.length ? [] : [{ key: 'equipment', href: path('equipment'), title: '설비대장이 비어 있습니다', sub: '리프트, 압축기 등을 등록하면 점검·검사와 이어집니다', badge: '입력 필요' }]),
    ],
  };
}

async function partner({ today, records }: Context): Promise<DeptView> {
  const month = today.slice(0, 7);
  const active = (key: RegisterKey) => ofMenu(records, key).filter((r) => !isClosed(r));
  const leads = ofMenu(records, 'leads');
  const mine = leads.filter((r) => monthOf(r) === month);
  const won_ = mine.filter((r) => r.data.outcome === '입고').length;
  return {
    metrics: [
      { label: '거래처', value: active('partners').length, unit: '곳', href: path('partners', 'open') },
      { label: '보험사·협력업체', value: active('insurers').length, unit: '곳', href: path('insurers', 'open') },
      { label: '고객', value: active('customers').length, unit: '명', href: path('customers', 'open') },
      { label: '이번 달 문의', value: mine.length, unit: '건', note: mine.length ? `입고 ${won_}건` : undefined, href: `${path('leads')}?period=month` },
      { label: '연락할 문의', value: active('leads').filter((r) => r.due_on && r.due_on <= today).length, unit: '건', alert: true, note: '연락일이 된 것', href: path('leads', 'open') },
    ],
    special: { title: '고객이 들어온 경로', note: '전체 기간', href: path('leads'), empty: '아직 등록한 문의가 없습니다.',
      rows: REGISTERS.leads.fields[0].options!.map((route) => ({ route, n: leads.filter((r) => r.data.route === route).length })).filter((x) => x.n).sort((a, b) => b.n - a.n)
        .map(({ route, n }) => ({ key: route, label: route, text: plural(n), percent: (n / leads.length) * 100, href: `${path('leads')}?q=${encodeURIComponent(route)}` })) },
    checks: active('partners').filter((r) => !r.data.phone).slice(0, 5).map((r) => ({ key: r.id, href: workHref(r), title: `${r.title} 연락처 없음`, badge: '입력 필요' })),
  };
}

async function general({ today, records }: Context): Promise<DeptView> {
  const active = (key: RegisterKey) => ofMenu(records, key).filter((r) => !isClosed(r));
  const posts = ofMenu(records, 'channels');
  const month = posts.filter((r) => r.status === '완료' && r.done_on!.startsWith(today.slice(0, 7)));
  return {
    metrics: [
      { label: '비품·소모품', value: active('supplies').length, unit: '종', href: path('supplies', 'open') },
      { label: '구입·점검할 물품', value: soon(active('supplies'), today, 14).length, unit: '종', alert: true, href: path('supplies', 'open') },
      { label: '차량·주차', value: active('vehicles').length, unit: '대', href: path('vehicles', 'open') },
      { label: '진행 중 공지·지원', value: active('notices').length, unit: '건', href: path('notices', 'open') },
      { label: '이번 달 게시', value: month.length, unit: '건', note: `예정 ${active('channels').length}건`, href: `${path('channels', 'done')}&period=month` },
    ],
    special: { title: '채널별 게시', note: '완료한 것', href: path('channels', 'done'), empty: '아직 완료한 게시물이 없습니다.',
      rows: REGISTERS.channels.fields[0].options!.map((type) => ({ type, n: posts.filter((r) => r.data.type === type && isClosed(r)).length })).filter((x) => x.n)
        .map(({ type, n }) => ({ key: type, label: type, text: plural(n), percent: (n / posts.filter(isClosed).length) * 100, href: `${path('channels', 'done')}&q=${encodeURIComponent(type)}` })) },
    checks: [...postingRows(records, today).filter((r) => r.state === 'missing').map((r) => ({ key: `post-${r.item.key}`, href: `/postings?item=${r.item.key}`, title: r.item.label, sub: '게시할 서류', badge: '아직' })), ...soon(active('vehicles'), today, 60).map((r) => ({ key: r.id, href: workHref(r), title: `${r.title} 보험·등록 만료`, right: r.due_on ?? undefined }))],
  };
}

const VIEWS: Record<string, (ctx: Context) => Promise<DeptView>> = { legal, hr, finance, repair, partner, general };
export async function readDept(id: string, ctx: Context) {
  const view = await VIEWS[id](ctx);
  const rate = monthRate(ctx.board, ctx.records, ctx.today, id);
  const mine = (f: Parameters<typeof pickItems>[1]) => pickItems(ctx.board, f, ctx.today).filter((i) => deptOf(i) === id);
  const paper = ctx.records.filter((r) => r.paper === '받을 예정' && (registersOf(id) as string[]).includes(r.menu));
  return { ...view, rate, open: mine('open'), soon: [...ctx.board.overdue, ...ctx.board.now, ...ctx.board.soon].filter((i) => deptOf(i) === id), late: mine('overdue').length,
    checks: [...paper.map((r) => ({ key: `p${r.id}`, href: workHref(r), title: r.title, sub: '종이 서류', badge: '받을 예정' })), ...view.checks] };
}
