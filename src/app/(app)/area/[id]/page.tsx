import { Plus, Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { NoAccess } from '@/components/no-access';
import { CheckTable, leftText } from '@/components/office/check-table';
import { TaskTable } from '@/components/office/task-table';
import { BarRows, Empty, Lines, Metrics, PageHead, Panel, type BarRow, type Metric } from '@/components/ui/board';
import { Rules } from '@/components/ui/rules';
import { Badge, Loading } from '@/components/ui/split-view';
import { fitPage, primaryButton } from '@/components/ui/styles';
import { findArea, screensOf } from '@/config/menu';
import { findRegister, registerPath, REGISTERS, type Register, type RegisterKey } from '@/config/registers';
import { PAGE_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { readAccidentYears } from '@/lib/accident-data';
import { isBad } from '@/lib/checks';
import { CORP_PAPERS } from '@/lib/corp-papers';
import { addDays, formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { progressOfMenus, screenOf } from '@/lib/office';
import { createClient } from '@/lib/supabase/server';
import { readBoard, readRepairStaff } from '@/lib/task-data';
import { byDday } from '@/lib/tasks';
import { technicianState } from '@/lib/technicians';
import { TRAINING_START, yearGroups } from '@/lib/training';
import { readPeople, readTraining } from '@/lib/training-data';
import { inState, isClosed, needsAction, ofMenu, showValue, workHref, type WorkRecord } from '@/lib/work';
import { readCheckRows, readFileNames, readWork } from '@/lib/work-data';
import { StaffForm } from './staff-form';

type Props = { params: Promise<{ id: string }> };
type Client = Awaited<ReturnType<typeof createClient>>;
export async function generateMetadata({ params }: Props): Promise<Metadata> { return { title: `${findArea((await params).id)?.node.label ?? '현황'} | 디엠 ERP` }; }

/** 정비업 인허가: 자격인력과 인허가 서류. */
async function License({ supabase, records, today }: { supabase: Client; records: WorkRecord[]; today: string }) {
  const [people, required, files, corp] = await Promise.all([readPeople(supabase), readRepairStaff(supabase), readFileNames(supabase), supabase.from('corp_papers').select('id, kind, dated_on').is('deleted_at', null).order('dated_on', { ascending: false }).order('created_at', { ascending: false })]);
  const { list, active, chiefs } = technicianState(records, people, today);
  const field = (REGISTERS.technicians as Register).fields.find((f) => f.key === 'license')!;
  const fileOf = (id: string) => files.filter((f) => f.record_id === id).at(-1);
  const permits = ofMenu(records, 'permits').filter((r) => !isClosed(r));
  const papers = CORP_PAPERS.filter((k) => k.key !== 'articles').map((k) => ({ ...k, row: corp.data?.find((p) => p.kind === k.key) }));
  const soon = [...permits, ...ofMenu(records, 'repair-changes')].filter((r) => inState(r, 'soon', today, records) || inState(r, 'overdue', today, records));
  const metrics: Metric[] = [
    { label: '필요한 자격인력', value: required, unit: '명', href: '#staff' },
    { label: '지금 자격인력', value: active, unit: '명', alert: active < required, note: active < required ? `${required - active}명 모자람` : '채움', href: registerPath('technicians') },
    { label: '정비책임자', value: chiefs, unit: '명', note: chiefs ? undefined : '정해야 합니다', href: registerPath('technicians') },
    { label: '신고·확인할 것', value: list.reduce((n, t) => n + t.issues.length, 0), unit: '건', alert: true, href: registerPath('technicians') },
    { label: '인허가 서류', value: permits.length + papers.filter((p) => p.row).length, unit: '종', href: registerPath('permits') },
    { label: '30일 안 갱신·신고', value: soon.length, unit: '건', alert: true, href: `${registerPath('permits')}?state=soon` },
  ];
  const open = 'inline-flex min-h-8 shrink-0 items-center gap-1 rounded-lg border border-stone-300 bg-white px-2.5 text-xs font-medium hover:border-orange-600 hover:text-orange-700';
  return (
    <>
      <Metrics label="정비업 인허가 핵심 숫자" items={metrics} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 fit:min-h-0 fit:flex-1 fit:grid-rows-[minmax(0,1fr)_minmax(0,1fr)] fit:gap-3">
        <Panel title="정비 자격인력" note="입사·퇴사는 직원명부와 이어집니다" aside={<Link href={`${registerPath('technicians')}?new`} className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-orange-700 hover:underline"><Plus aria-hidden className="size-3.5" />자격인력 등록</Link>}>
          <div id="staff" className="fit:h-full fit:overflow-y-auto">
            {list.length === 0 && <Empty>자격증이 있는 직원을 등록하면 인원과 신고 기한을 자동으로 셉니다.</Empty>}
            <ul className="divide-y divide-stone-100 text-sm">
              {list.map((t) => { const file = fileOf(t.record.id); return (
                <li key={t.record.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2">
                  <Link href={workHref(t.record)} className="font-medium hover:underline">{t.record.title}</Link><Badge>{String(t.record.data.type)}</Badge>
                  <span className="min-w-0 flex-1 text-stone-600">{showValue(field, t.record.data.license)}{t.left && ` · ${t.left} 퇴사·해임`}</span>
                  {t.issues.map((i) => <Badge key={i} tone="입력 필요">{i}</Badge>)}
                  {file ? <a href={`/api/work-files/${file.id}`} target="_blank" className={open}><Printer aria-hidden className="size-3.5" />자격증</a> : <Link href={workHref(t.record)} className={open}>자격증 올리기</Link>}
                </li>); })}
            </ul>
            <div className="border-t border-stone-100 px-4 py-3"><StaffForm value={required} /></div>
          </div>
        </Panel>
        <Panel title="인허가 서류" note="누르면 바로 열어 인쇄합니다" aside={<Link href={`${registerPath('permits')}?new`} className="inline-flex min-h-9 items-center gap-1 text-xs font-medium text-orange-700 hover:underline"><Plus aria-hidden className="size-3.5" />서류 등록</Link>}>
          <ul className="divide-y divide-stone-100 text-sm fit:h-full fit:overflow-y-auto">
            {papers.map((p) => (
              <li key={p.key} className="flex items-center gap-3 px-4 py-2"><Link href={`/corp/papers?kind=${p.key}`} className="min-w-0 flex-1 truncate font-medium hover:underline">{p.label}</Link><span className="text-xs tabular-nums text-stone-500">{p.row?.dated_on}</span>
                {p.row ? <a href={`/corp/papers/${p.row.id}/file`} target="_blank" className={open}><Printer aria-hidden className="size-3.5" />인쇄</a> : <Link href={`/corp/papers?kind=${p.key}`} className={open}>올리기</Link>}</li>
            ))}
            {permits.map((r) => { const file = fileOf(r.id); return (
              <li key={r.id} className="flex items-center gap-3 px-4 py-2"><Link href={workHref(r)} className="min-w-0 flex-1 truncate font-medium hover:underline">{r.title}</Link>{r.due_on && <Badge>{leftText(r.due_on, today)}</Badge>}
                {file ? <a href={`/api/work-files/${file.id}`} target="_blank" className={open}><Printer aria-hidden className="size-3.5" />인쇄</a> : <Link href={workHref(r)} className={open}>올리기</Link>}</li>); })}
          </ul>
        </Panel>
        <Panel title="입사·퇴사할 때 처리 순서">
          <ol className="space-y-2 px-4 py-3 text-sm fit:h-full fit:overflow-y-auto">
            {[['입사', '자격증 사본을 받아 자격인력으로 등록하고 파일을 올립니다. 일을 시작하기 전에 정비기술 신규교육을 받게 합니다.'],
              ['선임', '정비책임자로 정했으면 선임한 날을 적습니다. 20일 안에 정비사업조합에 선임신고서와 자격증 사본을 냅니다.'],
              ['퇴사', '직원명부에 퇴직일을 적으면 남은 인원을 다시 세고, 신고할 것이 할 일에 저절로 나옵니다.'],
              ['해임', '정비책임자가 그만두면 20일 안에 해임신고서를 냅니다. 새 정비책임자의 선임신고도 함께 합니다.'],
              ['정리', '신고한 날을 적고, 그만둔 사람은 상태를 종료로 바꿉니다. 자격증과 신고서는 그대로 남습니다.']].map(([name, body]) => <li key={name} className="flex gap-3"><strong className="w-9 shrink-0 text-orange-700">{name}</strong><span>{body}</span></li>)}
          </ol>
        </Panel>
        <Panel title="지켜야 할 점" note="2026-12-24 확인"><div className="p-3 fit:h-full fit:overflow-y-auto"><Rules rules={PAGE_RULES.technicians} open /></div></Panel>
      </div>
    </>
  );
}

async function Area({ params }: Props) {
  const { id } = await params;
  const found = findArea(id);
  if (!found) notFound();
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { node } = found;
  const today = todayInSeoul();
  const supabase = await createClient();
  const records = await readWork(supabase);
  const screens = screensOf(id);
  const menus = screens.filter((s) => s.id in REGISTERS).map((s) => s.id as RegisterKey);
  const head = (sub?: string) => (
    <PageHead title={node.label} sub={sub ?? formatDay(today)} actions={
      <details className="relative"><summary className={`${primaryButton} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}><Plus aria-hidden className="size-4" />등록</summary>
        <ul className="thin-scroll absolute right-0 z-10 mt-1 max-h-80 w-64 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-1.5 shadow-lg">{menus.map((m) => <li key={m}><Link href={`${registerPath(m)}?new`} className="flex min-h-9 items-center rounded-xl px-3 text-sm hover:bg-orange-50">{REGISTERS[m].label}</Link></li>)}</ul></details>} />
  );
  if (id === 'license') return <div className={fitPage}>{head()}<License supabase={supabase} records={records} today={today} /></div>;

  const [board, checks] = await Promise.all([readBoard(supabase, today, records), readCheckRows(supabase, records)]);
  const ids = new Set(screens.map((s) => s.id));
  const mine = [...board.overdue, ...board.now, ...board.soon].filter((i) => ids.has(screenOf(i)?.id ?? '')).sort(byDday);
  const rows = checks.filter((r) => r.group === id);
  const flagged = ofMenu(records, ...menus).filter((r) => needsAction(r, records));
  const due = rows.filter((r) => r.next && r.next <= addDays(today, 30)).length;
  const path = (key: RegisterKey, state = '') => `${registerPath(key)}${state && `?state=${state}`}`;
  const active = (key: RegisterKey) => ofMenu(records, key).filter((r) => !isClosed(r)).length;
  const month = (key: RegisterKey) => ofMenu(records, key).filter((r) => r.status === '완료' && r.done_on!.startsWith(today.slice(0, 7))).length;
  const metrics: Metric[] = [
    { label: '기한 지난 일', value: board.overdue.filter((i) => ids.has(screenOf(i)?.id ?? '')).length, unit: '건', alert: true, href: '/tasks?f=overdue&dept=repair' },
    { label: '30일 안 검사', value: due, unit: '건', alert: rows.some((r) => r.next && r.next < today), href: `/checks?g=${id}` },
    { label: '조치 필요', value: flagged.length + rows.filter(isBad).length, unit: '건', alert: true, href: '/work?dept=repair&state=action' },
  ];
  let bars: BarRow[] = menus.filter((m) => (findRegister(m)?.kind === 'task') && ofMenu(records, m).length).map((m) => { const p = progressOfMenus(records, [m]); return { key: m, label: REGISTERS[m].label, text: `${p.done} / ${p.total}건`, percent: p.percent, href: path(m, 'open') }; });
  let barTitle = '메뉴별 진행';
  if (id === 'safety') {
    const [years, training] = await Promise.all([readAccidentYears(supabase), readTraining(supabase)]);
    const year = Math.max(Number(TRAINING_START.slice(0, 4)), Number(today.slice(0, 4)));
    const courses = training.courses.filter((c) => c.is_active && c.cycle !== 'event').map((c) => {
      const groups = yearGroups(c, training.people, training.sessions, year, today);
      const now = c.cycle === 'half' ? groups.filter((g) => g.period.to >= today).slice(0, 1) : groups;
      const list = now.flatMap((g) => g.rows);
      return { c, done: list.filter((r) => r.done).length, total: list.length };
    }).filter((x) => x.total);
    metrics.push({ label: '이번 달 TBM', value: month('tbm'), unit: '회', href: `${path('tbm', 'done')}&period=month` }, { label: '개선조치 진행', value: active('risk-actions'), unit: '건', href: path('risk-actions', 'open') },
      { label: '올해 산업재해', value: years.get(Number(today.slice(0, 4))) ?? 0, unit: '건', alert: true, href: '/safety/accidents' });
    bars = courses.map(({ c, done, total }) => ({ key: c.code, label: c.name, text: `${done} / ${total}명`, percent: (done / total) * 100, href: `/training?y=${year}&id=${c.code}` }));
    barTitle = `${year}년 교육 이수`;
  } else if (id === 'environment') {
    metrics.push({ label: '환경기술인', value: active('env-manager'), unit: '명', note: active('env-manager') ? undefined : '선임 확인', href: path('env-manager') }, { label: '이번 달 운영일지', value: month('air-log'), unit: '건', href: `${path('air-log', 'done')}&period=month` }, { label: '처리할 폐기물', value: active('waste'), unit: '건', href: path('waste', 'open') });
  } else {
    metrics.push({ label: '등록한 설비', value: active('equipment'), unit: '대', note: active('equipment') ? undefined : '설비대장 등록 필요', href: path('equipment') }, { label: '진행 중 수리', value: active('maintenance'), unit: '건', href: path('maintenance', 'open') });
  }
  const links = screens.map((s) => { const n = s.id in REGISTERS ? ofMenu(records, s.id as RegisterKey).filter((r) => !isClosed(r)).length : 0; return { key: s.id, href: s.href, title: s.label, sub: s.trail.at(-1)?.id === id ? undefined : s.trail.at(-1)?.label, right: n ? `${n}건` : undefined }; });
  return (
    <div className={fitPage}>
      {head()}
      <Metrics label={`${node.label} 핵심 숫자`} items={metrics} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 fit:min-h-0 fit:flex-1 fit:grid-cols-3 fit:grid-rows-[minmax(0,1.1fr)_minmax(0,1fr)] fit:gap-3">
        <Panel className="md:col-span-2" title="검사·점검 현황" note="예정일, 실시일, 결과, 차기 검사일" aside={<span className="flex shrink-0 gap-3 text-xs font-medium"><a href={`/print/checks?g=${id}`} target="_blank" className="text-stone-600 hover:underline">인쇄</a><Link href={`/checks?g=${id}`} className="text-stone-600 hover:underline">통합현황</Link></span>}>
          <div className="fit:h-full fit:overflow-y-auto"><CheckTable rows={rows} today={today} compact /></div>
        </Panel>
        <Panel title="메뉴 바로가기" note={`${links.length}개`}><Lines scroll base={20} empty="" items={links} /></Panel>
        <Panel className="md:col-span-2 fit:col-span-2" title="할 일" note="30일 안에 시작하는 일까지" more={{ href: '/tasks?f=open&dept=repair', label: '전체 보기' }}><TaskTable base={8} items={mine.slice(0, 16)} today={today} empty="30일 안에 할 일이 없습니다." /></Panel>
        <Panel title={barTitle} note={id === 'safety' ? '마친 사람 / 대상' : '완료 / 전체'} more={id === 'safety' ? { href: '/training', label: '교육 현황' } : undefined}><BarRows rows={bars} empty="아직 등록한 업무가 없습니다." /></Panel>
      </div>
    </div>
  );
}
export default function AreaPage(props: Props) { return <Loading><Area {...props} /></Loading>; }
