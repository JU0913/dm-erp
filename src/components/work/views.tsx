// 메뉴마다 내용에 맞게 보여주는 화면(src/config/views.ts). 누르면 어디서나 오른쪽에 같은 상세가 열린다.
import { ArrowRight, Car, Check, ChevronLeft, ChevronRight, ClipboardCheck, Flame, Forklift, Gauge, Package, Paperclip, Phone, Plug, Plus, Printer, Ruler, SprayCan, Upload, Wind, type LucideIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { MaskFileInput } from '@/components/ui/mask-file';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Badge } from '@/components/ui/split-view';
import { secondaryButton } from '@/components/ui/styles';
import { checkDef } from '@/config/checks';
import { registerPath, REGISTERS, type Register, type RegisterKey } from '@/config/registers';
import type { View } from '@/config/views';
import { isCheckup, readRoster, rosterSummary } from '@/lib/checkup';
import { addDays, addMonths, formatDay } from '@/lib/dates';
import type { Unit } from '@/lib/parking';
import { boardColumns, calendarDay, clocks, daysBetween, dday, missedDays, monthCells, periodAxis, periodBars, riskGroups, STATUS_COLUMNS, totalsOf, tradeOf, weekOf, weekRows, weekday } from '@/lib/views';
import { checkOf, dayOf, isClosed, needsAction, ofMenu, showValue, sum, won, workHref, workState, type WorkRecord } from '@/lib/work';
import { linesOf, linkedRisks, REVIEW } from '@/lib/tbm';
import { changeTopic, makeWeek, noteTbm, signWeek } from '@/app/(app)/work/tbm-actions';
import { MoveSelect } from './move';
import { TbmAuto } from './tbm-auto';

export type ViewProps = {
  menu: RegisterKey; view: View; records: WorkRecord[]; all: WorkRecord[]; today: string; selected?: string;
  /** 지금 보는 달이나 주를 잃지 않고 상세를 연다. */ href: (extra: Record<string, string>) => string;
  files: { id: string; record_id: string; name: string }[]; people: { id: string; name: string; left_on: string | null }[]; holidays: Map<string, string>; units: Unit[]; month: string; week: string;
};
const box = 'overflow-hidden rounded-2xl border border-stone-200 bg-white';
const cards = 'grid grid-cols-[repeat(auto-fill,minmax(min(100%,14.5rem),1fr))] gap-3';
const on = (active: boolean) => (active ? 'border-orange-600 ring-1 ring-orange-600' : 'border-stone-200 hover:border-orange-400');
const None = ({ children }: { children: ReactNode }) => <p className={`${box} px-4 py-10 text-center text-sm text-stone-600`}>{children}</p>;
const NOTHING = '아직 등록한 기록이 없습니다. 오른쪽 위 등록을 누르세요.';
const field = (menu: RegisterKey, key: string) => (REGISTERS[menu] as Register).fields.find((f) => f.key === key);
/** 칸 이름과 값. 비어 있으면 빠진다. */
const shown = (r: WorkRecord, keys: string[] = []) => keys.flatMap((key) => { const f = field(r.menu, key); const text = f && showValue(f, r.data[key]); return text ? [{ key, label: f!.label.replace(/\(.*\)$/, ''), text }] : []; });
const toneOf = (due: string | null | undefined, today: string) => (!due ? 'gray' : due < today ? 'late' : daysBetween(today, due) <= 30 ? 'red' : daysBetween(today, due) <= 90 ? 'orange' : 'gray');
const DUE: Record<string, string> = { late: 'bg-red-600 text-white', red: 'bg-red-100 text-red-800', orange: 'bg-orange-100 text-orange-800', gray: 'bg-stone-100 text-stone-700' };
const FILL: Record<string, string> = { late: 'bg-red-600', red: 'bg-red-600', orange: 'bg-orange-400', gray: 'bg-stone-500' };
const Due = ({ day, today }: { day?: string | null; today: string }) => (day ? <span className={`shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium tabular-nums ${DUE[toneOf(day, today)]}`}>{dday(day, today)}</span> : null);
const Meter = ({ percent, tone = 'gray', tall }: { percent: number; tone?: string; tall?: boolean }) => <span aria-hidden className={`block overflow-hidden rounded-full bg-stone-200 ${tall ? 'h-2.5' : 'h-1.5'}`}><span className={`block h-full rounded-full ${FILL[tone]}`} style={{ width: `${Math.max(0, Math.min(100, percent))}%` }} /></span>;
const Head = ({ title, right }: { title: string; right?: ReactNode }) => <div className="flex min-h-11 flex-wrap items-center justify-between gap-2 border-b border-stone-200 px-4 py-1.5"><h2 className="font-semibold">{title}</h2>{right}</div>;
const step = 'inline-grid size-9 place-items-center rounded-lg border border-stone-300 bg-white hover:bg-stone-50';

const TYPE_ICON: Record<string, LucideIcon> = { 리프트: Car, 도장부스: SprayCan, '압축기·압력용기': Gauge, 지게차: Forklift, '검사·측정기기': Ruler, 방지시설: Wind, 소방: Flame, 전기: Plug };

function Tiles({ records, all, today, href, selected }: ViewProps) {
  if (!records.length) return <None>아직 등록한 설비가 없습니다. 오른쪽 위 등록을 누르세요. 한 번 등록하면 점검, 검사, 수리에서 골라 씁니다.</None>;
  const rows = records.map((r) => {
    const mine = all.filter((x) => x.equipment_id === r.id);
    const open = mine.filter((x) => !isClosed(x) && x.due_on && x.menu !== 'maintenance').sort((a, b) => a.due_on!.localeCompare(b.due_on!))[0];
    const done = mine.filter((x) => x.status === '완료').sort((a, b) => b.done_on!.localeCompare(a.done_on!));
    return { r, next: open, check: done.find((x) => x.menu !== 'maintenance'), repair: done.find((x) => x.menu === 'maintenance'), broken: mine.find((x) => x.menu === 'maintenance' && !isClosed(x)) };
  }).sort((a, b) => Number(isClosed(a.r)) - Number(isClosed(b.r)) || Number(!a.broken) - Number(!b.broken) || (a.next?.due_on ?? '9999').localeCompare(b.next?.due_on ?? '9999'));
  return (
    <ul className={cards}>
      {rows.map(({ r, next, check, repair, broken }) => { const Icon = TYPE_ICON[String(r.data.type)] ?? Package; const tone = toneOf(next?.due_on, today); return (
        <li key={r.id}><Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className={`flex h-full flex-col gap-3 rounded-2xl border bg-white p-4 text-sm ${on(r.id === selected)}`}>
          <span className="flex items-center gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-xl bg-stone-100 text-orange-700"><Icon aria-hidden className="size-5" /></span>
            <span className="min-w-0 flex-1"><strong className="block text-[15px] leading-snug [overflow-wrap:anywhere]">{r.title}</strong><span className="block truncate text-xs text-stone-600">{[r.data.place, r.data.number].filter(Boolean).join(' · ') || String(r.data.type ?? '')}</span></span>
            <Badge tone={isClosed(r) ? '종료' : broken ? '기한 지남' : '사용 중'}>{isClosed(r) ? '종료' : broken ? '수리 중' : '쓰는 중'}</Badge></span>
          <span className="block space-y-1 rounded-xl bg-stone-50 px-3 py-2 text-xs"><span className="flex justify-between gap-2"><span className="text-stone-600">최근 점검·검사</span><span className="truncate">{check ? `${check.done_on} ${check.data.result ?? ''}` : '없음'}</span></span><span className="flex justify-between gap-2"><span className="text-stone-600">최근 수리</span><span>{repair?.done_on ?? '없음'}</span></span></span>
          <span className="mt-auto block space-y-1.5"><span className="flex items-center justify-between gap-2 text-xs"><span className="truncate">{next ? `다음 ${next.due_on}` : '다음 검사일을 적지 않음'}</span><Due day={next?.due_on} today={today} /></span><Meter percent={next ? 100 - Math.min(97, daysBetween(today, next.due_on!) / 3.65) : 0} tone={tone} /></span>
        </Link></li>); })}
    </ul>
  );
}

const Sheet = () => <span aria-hidden className="flex h-36 w-[6.75rem] flex-col items-center gap-1.5 rounded border border-stone-300 bg-white px-3 pb-2.5 pt-4"><span className="mb-1.5 h-1.5 w-3/5 rounded-full bg-stone-500" />{[90, 72, 84, 58, 78].map((w) => <span key={w} className="h-1 rounded-full bg-stone-200" style={{ width: `${w}%` }} />)}<span className="ml-auto mt-auto size-4 rounded border-[1.5px] border-orange-500" /></span>;
function Papers({ menu, records, files, today, href, selected }: ViewProps) {
  if (!records.length) return <None>{NOTHING}</None>;
  return (
    <ul className={cards}>
      {records.map((r) => { const file = files.filter((f) => f.record_id === r.id).at(-1); return (
        <li key={r.id} className={`flex flex-col overflow-hidden rounded-2xl border bg-white text-sm ${on(r.id === selected)}`}>
          <Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className="flex flex-1 flex-col">
            <span className="grid h-44 place-items-center overflow-hidden bg-stone-100">
              {!file ? <span className="flex h-36 w-[6.75rem] flex-col items-center justify-center gap-1.5 rounded border-[1.5px] border-dashed border-orange-400 bg-white text-xs font-semibold text-orange-800"><Upload aria-hidden className="size-5" />파일 없음</span>
                // 로그인한 사람만 볼 수 있는 주소라 next/image로 다시 만들 수 없다.
                // eslint-disable-next-line @next/next/no-img-element
                : /\.(png|jpe?g|webp)$/i.test(file.name) ? <img src={`/api/work-files/${file.id}`} alt="" loading="lazy" className="h-full w-full object-cover object-top" /> : <Sheet />}
            </span>
            <span className="block space-y-2 px-3.5 pb-2 pt-3"><strong className="block leading-snug">{r.title}</strong><span className="block text-xs text-stone-600">{[r.data.type, r.data.agency ?? r.data.place, r.data.issued_on ?? r.data.on].filter(Boolean).join(' · ')}</span>
              <span className="flex flex-wrap gap-1.5">{isClosed(r) ? <Badge>종료</Badge> : r.due_on ? <Due day={r.due_on} today={today} /> : <Badge>만료일 없음</Badge>}{r.data.from && <Badge tone="진행 중">양도받음</Badge>}</span></span>
          </Link>
          <span className="px-3.5 pb-3">{file ? <a href={`/api/work-files/${file.id}`} target="_blank" className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-orange-700 hover:underline"><Printer aria-hidden className="size-3.5" />바로 열기 · 인쇄</a> : <Link href={href({ id: r.id })} scroll={false} className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-orange-700 hover:underline"><Upload aria-hidden className="size-3.5" />파일 올리기</Link>}</span>
        </li>); })}
      <li><Link href={`${registerPath(menu)}?new`} className="grid h-full min-h-40 place-items-center rounded-2xl border-[1.5px] border-dashed border-orange-300 bg-orange-50 text-sm font-semibold text-orange-800 hover:border-orange-500"><span className="flex flex-col items-center gap-1"><Plus aria-hidden className="size-5" />새로 등록</span></Link></li>
    </ul>
  );
}

function Bars({ menu, view, records, today, href, selected }: ViewProps & { view: Extract<View, { kind: 'bars' }> }) {
  const axis = periodAxis(today);
  const rows = periodBars(records, view.start, today);
  const closed = records.length - rows.length;
  if (!rows.length) return <None>{closed ? '모두 끝난 기록입니다. 목록에서 볼 수 있습니다.' : NOTHING}</None>;
  const note = (r: WorkRecord) => (menu === 'loans' ? [r.data.bank, typeof r.data.balance === 'number' && `남은 돈 ${won(r.data.balance)}`] : menu === 'officers' ? [r.data.position] : [r.data.type, r.data.partner]).filter(Boolean).join(' · ');
  return (
    <section aria-label="기간" className={box}>
      <Head title="언제 끝나나" right={<span className="flex items-center gap-1.5 text-xs text-stone-600"><span aria-hidden className="h-3.5 w-0.5 bg-red-600" />오늘 · 끝나는 날이 가까운 순서</span>} />
      <div aria-hidden className="hidden items-center border-b border-stone-200 bg-stone-50 px-4 py-1.5 text-xs text-stone-600 @3xl:flex"><span className="w-52 shrink-0" /><span className="relative h-4 flex-1">{axis.months.filter((_, i) => i % 2 === 0).map((m) => <span key={m} className={`absolute whitespace-nowrap pl-1 ${m.slice(5, 7) === '01' ? 'font-bold text-stone-900' : ''}`} style={{ left: `${axis.at(m)}%` }}>{m.slice(5, 7) === '01' ? `${m.slice(0, 4)}.` : ''}{Number(m.slice(5, 7))}월</span>)}</span><span className="w-24 shrink-0" /></div>
      <ul className="divide-y divide-stone-100">
        {rows.map(({ record: r, left, width, before, after }) => (
          <li key={r.id}><Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-4 py-2.5 text-sm @3xl:grid-cols-[12.25rem_minmax(0,1fr)_5.25rem] ${r.id === selected ? 'bg-orange-50' : 'hover:bg-stone-50'}`}>
            <span className="min-w-0"><strong className="block truncate">{r.title}</strong><span className="block truncate text-xs text-stone-600">{note(r)}</span></span>
            <span className="relative order-last col-span-2 block h-5 self-center @3xl:order-none @3xl:col-span-1 @3xl:h-9">
              {axis.months.map((m) => <span key={m} aria-hidden className="absolute inset-y-0 w-px bg-stone-100" style={{ left: `${axis.at(m)}%` }} />)}
              <span aria-hidden className={`absolute top-1/2 h-4 -translate-y-1/2 ${FILL[toneOf(r.due_on, today)]} ${before ? '' : 'rounded-l'} ${after ? '' : 'rounded-r'}`} style={{ left: `${left}%`, width: `${width}%` }} />
              <span aria-hidden className="absolute inset-y-0 w-0.5 bg-red-600" style={{ left: `${axis.at(today)}%` }} />
            </span>
            <span className="text-right">{r.due_on ? <><Due day={r.due_on} today={today} /><span className="mt-0.5 block text-[11px] tabular-nums text-stone-500">{r.due_on}</span></> : <span className="text-xs text-stone-500">끝나는 날 없음</span>}</span>
          </Link></li>
        ))}
      </ul>
      {closed > 0 && <p className="border-t border-stone-100 px-4 py-2 text-xs text-stone-500">종료한 {closed}건은 목록에 있습니다.</p>}
    </section>
  );
}

function Board({ menu, view, records, all, today, href, selected }: ViewProps & { view: Extract<View, { kind: 'board' }> }) {
  const columns = boardColumns(records, view.by, view.columns, view.blank);
  const sources = menu === 'leads' ? (field(menu, 'route')?.options ?? []).map((o) => ({ name: o, list: records.filter((r) => r.data.route === o) })).filter((x) => x.list.length).sort((a, b) => b.list.length - a.list.length) : [];
  const LIMIT = 12;
  return (
    <div className="space-y-4">
      {sources.length > 0 && <section aria-label="어디서 알고 왔나" className={box}><Head title="어디서 알고 왔나" right={<span className="text-xs text-stone-600">문의 {records.length}건 중 입고 {records.filter((r) => r.data.outcome === '입고').length}건</span>} />
        <ul className="grid gap-x-6 px-4 py-2 text-sm @2xl:grid-cols-2">{sources.map((s) => <li key={s.name} className="grid grid-cols-[7rem_1fr_auto] items-center gap-3 py-1"><span className="truncate">{s.name}</span><Meter percent={(s.list.length / sources[0].list.length) * 100} tall /><span className="text-xs tabular-nums"><strong>{s.list.length}건</strong> <span className="text-stone-500">입고 {s.list.filter((r) => r.data.outcome === '입고').length}</span></span></li>)}</ul></section>}
      <div className="thin-scroll grid auto-cols-[minmax(13.5rem,1fr)] grid-flow-col gap-3 overflow-x-auto pb-1">
        {columns.map((c) => (
          <section key={c.name} aria-label={c.name} className="min-h-40 rounded-2xl bg-stone-200/60 p-2.5">
            <h2 className="flex items-center gap-2 px-1.5 pb-2 font-semibold">{c.name}<span className="rounded-full bg-stone-800 px-2 text-xs leading-5 text-white">{c.records.length}</span></h2>
            <ul className="space-y-2">
              {c.records.slice(0, LIMIT).map((r) => { const info = shown(r, view.show); const next = needsAction(r, all); return (
                <li key={r.id} className={`rounded-xl border bg-white p-3 text-sm ${on(r.id === selected)}`}>
                  <Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className="block">
                    <strong className="block leading-snug">{r.title}</strong>
                    {menu === 'risk-actions' && info.length > 0 ? <span className="mt-1.5 flex items-center gap-1.5 text-xs">{r.data.before ? <Level value={String(r.data.before)} /> : '조치 전'}<ArrowRight aria-hidden className="size-3.5 text-stone-500" />{r.data.after ? <Level value={String(r.data.after)} /> : <span className="text-stone-600">조치 후 확인 전</span>}</span>
                      : info.length > 0 && <span className="mt-0.5 block truncate text-xs text-stone-600">{info.map((i) => i.text).join(' · ')}</span>}
                    <span className="mt-2 flex flex-wrap items-center gap-1.5">{isClosed(r) ? <span className="text-xs text-stone-500">{r.done_on ?? dayOf(r)} 완료</span> : <Due day={r.due_on} today={today} />}{next && <Badge>조치 필요</Badge>}</span>
                  </Link>
                  {!isClosed(r) && <MoveSelect id={r.id} title={r.title} value={c.value} options={view.columns ?? STATUS_COLUMNS.filter((s) => s !== '완료')} />}
                  {!isClosed(r) && !view.by && <Link href={href({ id: r.id, done: '' })} scroll={false} className="mt-1.5 inline-flex min-h-9 items-center gap-1 text-xs font-medium text-orange-700 hover:underline"><Check aria-hidden className="size-3.5" />완료 처리</Link>}
                </li>); })}
            </ul>
            {c.records.length > LIMIT && <p className="px-1.5 pt-2 text-xs text-stone-600">외 {c.records.length - LIMIT}건은 목록에 있습니다.</p>}
          </section>
        ))}
      </div>
    </div>
  );
}

function Month({ menu, records, today, href, selected, month, holidays }: ViewProps) {
  const cells = monthCells(month);
  const byDay = new Map<string, WorkRecord[]>();
  for (const r of records) { const d = calendarDay(r); byDay.set(d, [...(byDay.get(d) ?? []), r]); }
  const missed = menu === 'air-log' ? new Set(missedDays(records, month, today, holidays)) : new Set<string>();
  const go = (n: number) => href({ m: addMonths(`${month}-01`, n).slice(0, 7) });
  const count = cells.reduce((n, d) => n + (d ? byDay.get(d)?.length ?? 0 : 0), 0);
  return (
    <section aria-label="달력" className={box}>
      <Head title={`${month.slice(0, 4)}년 ${Number(month.slice(5))}월`} right={<span className="flex items-center gap-2 text-xs text-stone-600"><span>{count}건{missed.size > 0 && <strong className="ml-2 text-red-700">빠진 날 {missed.size}일</strong>}</span><Link href={go(-1)} aria-label="지난달" className={step}><ChevronLeft aria-hidden className="size-4" /></Link><Link href={go(1)} aria-label="다음 달" className={step}><ChevronRight aria-hidden className="size-4" /></Link></span>} />
      <div className="grid grid-cols-7 gap-px border-b border-stone-200 bg-stone-200 text-sm">
        {['일', '월', '화', '수', '목', '금', '토'].map((d, i) => <div key={d} className={`bg-stone-50 py-1.5 text-center text-xs font-medium ${i === 0 ? 'text-red-700' : 'text-stone-600'}`}>{d}</div>)}
        {cells.map((d, i) => { const list = d ? byDay.get(d) ?? [] : []; const off = d && (weekday(d) === 0 || holidays.has(d)); return (
          <div key={d ?? `x${i}`} className={`min-h-16 min-w-0 p-1 sm:min-h-24 sm:p-1.5 ${!d ? 'bg-stone-50' : missed.has(d) ? 'bg-red-50' : d === today ? 'bg-orange-50' : 'bg-white'}`}>
            {d && <><span className="flex items-center justify-between gap-1"><span className={`text-xs tabular-nums sm:text-sm ${d === today ? 'grid size-6 place-items-center rounded-full bg-orange-600 font-bold text-white' : off ? 'text-red-700' : ''}`}>{Number(d.slice(8))}</span>
              {missed.has(d) ? <Link href={`${registerPath(menu)}?new&due=${d}`} className="text-[11px] font-semibold text-red-700 underline">빠짐</Link> : holidays.has(d) && <span className="hidden truncate text-[11px] text-red-700 sm:block">{holidays.get(d)}</span>}</span>
              <ul className="mt-0.5 space-y-0.5">{list.slice(0, 3).map((r) => <li key={r.id}><Link href={href({ id: r.id })} scroll={false} title={r.title} aria-current={r.id === selected ? 'true' : undefined} className={`flex min-h-6 items-center gap-1 rounded px-1 text-[11px] sm:text-xs ${r.id === selected ? 'bg-orange-200' : isClosed(r) ? 'bg-green-50 text-green-900 hover:bg-green-100' : r.due_on && r.due_on < today ? 'bg-red-100 text-red-800' : 'bg-stone-100 hover:bg-orange-100'}`}>{isClosed(r) && <Check aria-label="완료" className="size-3 shrink-0" />}<span className="truncate">{r.title}</span></Link></li>)}
                {list.length > 3 && <li className="px-1 text-[11px] text-stone-500">외 {list.length - 3}건</li>}</ul></>}
          </div>); })}
      </div>
      <p className="px-4 py-2 text-xs text-stone-600">초록은 마친 일, 회색은 예정, 빨강은 기한이 지난 일입니다.{menu === 'air-log' && ' 빠진 날은 처음 적은 날부터 평일만 셉니다.'}</p>
    </section>
  );
}

const FLOW = [['hazard', '위험요인'], ['action', '예방대책'], ['checks', '당일 확인사항']] as const;
/** 회의할 때 함께 보는 한 장. 대분류, 주제, 위험요인, 예방대책, 확인사항, 참석자, 개선조치 순서다. */
function Meeting({ record: r, all, today }: { record: WorkRecord; all: WorkRecord[]; today: string }) {
  const topics = ofMenu(all, 'tbm-topics').filter((t) => !isClosed(t));
  const groups = [...new Set(topics.map((t) => String(t.data.category ?? '')))].sort((a, b) => a.localeCompare(b, 'ko'));
  const linked = linkedRisks(r, all);
  const made = all.filter((a) => a.source_id === r.id);
  const open = !isClosed(r);
  const area = 'w-full rounded-xl border border-stone-300 bg-white px-3 py-2 font-normal';
  return (
    <section aria-label="회의 내용" className={box}>
      <Head title={`${r.due_on === today ? '오늘 회의' : `${formatDay(r.due_on!).replace(/^\d+년 /, '')} 회의`}`} right={<span className="text-xs text-stone-600">5~10분이면 충분합니다</span>} />
      <div className="space-y-4 p-4 text-sm">
        <div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><p className="font-medium text-orange-700">{r.data.category || '주제를 고르지 않았습니다'}</p><h3 className="text-xl font-bold">{r.title}</h3></div>
          {open && topics.length > 0 && <details key={r.title} className="w-full rounded-xl border border-stone-200 px-3 @2xl:w-80"><summary className="flex min-h-10 cursor-pointer items-center font-medium text-orange-700">다른 주제로 바꾸기</summary><div className="pb-3"><SaveForm action={changeTopic} submitLabel="이 주제로 바꾸기"><input type="hidden" name="id" value={r.id} /><select name="topic" required defaultValue="" aria-label="바꿀 주제" className={`${area} min-h-10`}><option value="">주제 고르기</option>{groups.map((g) => <optgroup key={g} label={g || '구분 없음'}>{topics.filter((t) => String(t.data.category ?? '') === g).map((t) => <option key={t.id} value={t.id}>{t.title}</option>)}</optgroup>)}</select></SaveForm></div></details>}</div>
        <div className="grid gap-3 @2xl:grid-cols-3">{FLOW.map(([key, name]) => { const lines = linesOf(r.data[key]); return (
          <div key={key} className={`rounded-xl border p-3 ${key === 'checks' ? 'border-orange-300 bg-orange-50' : 'border-stone-200'}`}><h4 className="mb-1.5 text-xs font-semibold text-stone-600">{name}</h4>
            {lines.length ? <ul className="space-y-1.5 text-[15px] leading-snug">{lines.map((l, i) => <li key={i} className="flex gap-2">{key === 'checks' ? <span aria-hidden className="mt-0.5 size-4 shrink-0 rounded border border-stone-400 bg-white" /> : <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-orange-500" />}<span>{l}</span></li>)}</ul> : <p className="text-stone-500">적지 않았습니다</p>}</div>); })}</div>
        <div className="rounded-xl bg-stone-50 p-3"><h4 className="mb-1 text-xs font-semibold text-stone-600">우리 회사 기록에서 이어진 위험</h4>
          {linked.length ? <ul className="space-y-1">{linked.map((l) => <li key={l.key}><Link href={l.href} className="flex flex-wrap items-baseline gap-x-2 hover:underline"><span className="shrink-0 text-xs font-semibold text-orange-700">{l.label}</span><span>{l.text}</span></Link></li>)}</ul> : <p className="text-stone-600">{r.data.category === REVIEW ? '최근 아차사고와 끝나지 않은 개선조치가 없습니다.' : '이 주제와 맞는 위험성평가가 아직 없습니다. 위험성평가에 적으면 여기에 나옵니다.'}</p>}</div>
        {open ? (
          <SaveForm key={r.id} action={noteTbm} submitLabel="회의 내용 저장"><input type="hidden" name="id" value={r.id} />
            <div className="grid gap-3 @2xl:grid-cols-3">
              <label className="space-y-1.5 font-medium"><span>오늘 할 작업·평소와 다른 작업</span><textarea name="today" rows={2} maxLength={2000} defaultValue={String(r.data.today ?? '')} placeholder="예: 전기차 1대 입고, 외부 업체 부스 수리" className={area} /></label>
              <label className="space-y-1.5 font-medium"><span>참석자</span><textarea name="attendees" rows={2} maxLength={200} defaultValue={String(r.data.attendees ?? '')} placeholder="비워 두면 주간 일지에 현장직 이름이 모두 나옵니다" className={area} /></label>
              <label className="space-y-1.5 font-medium"><span>새로 찾은 위험·개선할 것</span><textarea name="found" rows={2} maxLength={2000} defaultValue={String(r.data.found ?? '')} placeholder="없으면 비워 두기" className={area} /></label>
            </div></SaveForm>
        ) : <dl className="grid gap-3 @2xl:grid-cols-3">{(['today', 'attendees', 'found'] as const).map((k) => <div key={k}><dt className="text-xs font-semibold text-stone-600">{field('tbm', k)!.label}</dt><dd className="whitespace-pre-wrap">{r.data[k] || '-'}</dd></div>)}</dl>}
        {(r.data.found || made.length > 0) && <div className="flex flex-wrap items-center gap-2 border-t border-stone-200 pt-3"><strong>개선조치</strong>{made.map((a) => <Link key={a.id} href={workHref(a)} className="inline-flex items-center gap-1.5 text-orange-700 underline">{a.title}<Badge>{workState(a, today)}</Badge></Link>)}
          {r.data.found && <><Link href={`${registerPath('risk-actions')}?new&from=${r.id}`} className={secondaryButton}>개선조치 만들기</Link><Link href={`${registerPath('risk-assessments')}?new&from=${r.id}`} className={secondaryButton}>위험성평가에 올리기</Link></>}</div>}
      </div>
    </section>
  );
}

function Week({ records, all, today, href, selected, week, holidays, files }: ViewProps) {
  const w = weekOf(records, week);
  const rows = weekRows(records).slice(0, 8);
  const mine = w.days.flatMap((d) => d.records);
  const filed = new Set(files.map((f) => f.record_id));
  const month = records.filter((r) => (r.due_on ?? '').startsWith(today.slice(0, 7)));
  const late = month.filter((r) => !isClosed(r) && r.due_on! < today).length;
  const signed = mine.length > 0 && mine.every((r) => filed.has(r.id));
  const numbers: [string, string, string, boolean][] = [['이번 달 실시 대상', `${month.length}`, '일', false], ['확인 완료', `${month.filter(isClosed).length}`, '일', false], ['실시 확인 안 한 날', `${late}`, '일', late > 0], ['서명지 없는 주', `${rows.filter((x) => x.done && !records.some((r) => filed.has(r.id) && r.due_on && r.due_on >= x.from && r.due_on <= addDays(x.from, 6))).length}`, '주', false]];
  const meeting = mine.find((r) => r.id === selected) ?? mine.find((r) => r.due_on === today) ?? mine[0];
  const blank = w.days.filter((d) => !d.records.length && !holidays.has(d.day) && ![0, 6].includes(weekday(d.day)));
  return (
    <div className="space-y-4">
      <TbmAuto />
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-2xl border border-stone-200 bg-stone-200 @2xl:grid-cols-4">{numbers.map(([k, v, u, bad]) => <div key={k} className="bg-white px-4 py-2.5"><dt className="text-xs text-stone-600">{k}</dt><dd className={`text-2xl font-bold tabular-nums ${bad ? 'text-red-700' : ''}`}>{v}<span className="ml-0.5 text-sm font-medium text-stone-500">{u}</span></dd></div>)}</dl>
      <section aria-label="주간 TBM" className={box}>
        <Head title={`${w.from <= today && today <= addDays(w.from, 6) ? '이번 주 ' : ''}${formatDay(w.from).replace(/^\d+년 /, '')} ~ ${formatDay(w.to).replace(/^\d+년 /, '')}`} right={<span className="flex items-center gap-2"><Link href={href({ w: addDays(w.from, -7) })} aria-label="지난주" className={step}><ChevronLeft aria-hidden className="size-4" /></Link><Link href={href({ w: addDays(w.from, 7) })} aria-label="다음 주" className={step}><ChevronRight aria-hidden className="size-4" /></Link></span>} />
        <div className="space-y-3 p-4">
          <ul className="grid grid-cols-2 gap-2 @xl:grid-cols-5">
            {w.days.map((d) => { const r = d.records[0]; const off = holidays.get(d.day); const name = ['일', '월', '화', '수', '목', '금', '토'][weekday(d.day)]; const state = r ? (isClosed(r) ? '확인 완료' : d.day === today ? '오늘' : d.day < today ? '확인 전' : '예정') : off ? '쉬는 날' : '비어 있음'; return (
              <li key={d.day}><Link href={r ? href({ id: r.id }) : `${registerPath('tbm')}?new&due=${d.day}`} scroll={false} aria-current={r && r.id === selected ? 'true' : undefined} className={`flex h-full min-h-32 flex-col items-center gap-1 rounded-xl border p-3 text-center text-sm ${r && r.id === selected ? 'border-orange-600 ring-1 ring-orange-600' : d.day === today ? 'border-orange-500 bg-orange-50' : off && !r ? 'border-stone-200 bg-stone-50' : 'border-stone-200 hover:border-orange-400'}`}>
                <strong className={d.day === today ? 'text-orange-800' : ''}>{name}</strong><span className="text-xs tabular-nums text-stone-600">{d.day.slice(5).replace('-', '.')}</span>{r?.data.category && <span className="text-xs text-orange-700">{r.data.category}</span>}<span className="line-clamp-3 flex-1 font-medium">{r?.title ?? off ?? <Plus aria-hidden className="mx-auto size-4 text-stone-400" />}</span>
                {d.records.length > 1 && <span className="text-xs text-stone-500">외 {d.records.length - 1}건</span>}
                <Badge tone={state === '확인 완료' ? '완료' : state === '확인 전' ? '조치 필요' : state === '오늘' ? '예정' : state}>{state}</Badge></Link></li>); })}
          </ul>
          <div className="flex flex-wrap items-start gap-2">
            {blank.length > 0 && <ConfirmButton action={makeWeek} id={w.from} tone="primary" label={`빈 ${blank.length}일 일지 만들기`} question={`${formatDay(w.from)} 주의 빈 ${blank.length}일에 일지를 만들까요? 오늘부터는 요일에 맞는 주제를 넣고, 지난 날은 실제로 한 내용을 적도록 비워 둡니다.`} />}
            {mine.length > 0 && <a href={`/print/safety?doc=tbm&w=${w.from}&o=l`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />주간 일지 출력</a>}
          </div>
          {mine.some((r) => r.due_on! <= today) && <details key={`${w.from}-${mine.filter((r) => filed.has(r.id)).length}`} className="rounded-xl border border-dashed border-orange-300 bg-orange-50 px-4 text-sm"><summary className="flex min-h-11 cursor-pointer items-center gap-2 font-medium text-orange-800"><Upload aria-hidden className="size-4" />{signed ? '서명한 일지를 올렸습니다. 한 번 더 올리기' : '서명한 주간 일지 올리기'}</summary>
            <div className="pb-4"><SaveForm action={signWeek} submitLabel="올리고 확인 완료로 바꾸기"><input type="hidden" name="week" value={w.from} /><p className="text-stone-700">오늘까지의 일지 {mine.filter((r) => r.due_on! <= today).length}건에 이 파일을 붙이고, 아직 확인하지 않은 날은 완료로 바꿉니다. 실제로 하지 않은 날이 있으면 그 일지를 먼저 지우거나 날짜를 바꿔 주세요.</p><MaskFileInput label="서명한 일지 (PDF나 사진, 20MB까지)" /></SaveForm></div></details>}
        </div>
      </section>
      {meeting && <Meeting record={meeting} all={all} today={today} />}
      {rows.length > 0 && <section aria-label="주간 관리대장" className={box}><Head title="주간 TBM 관리대장" />
        <ul className="divide-y divide-stone-100 text-sm">{rows.map((x) => { const has = records.some((r) => filed.has(r.id) && r.due_on && r.due_on >= x.from && r.due_on <= addDays(x.from, 6)); return <li key={x.from}><Link href={href({ w: x.from })} className={`grid min-h-11 grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 px-4 ${x.from === w.from ? 'bg-orange-50' : 'hover:bg-stone-50'}`}><span className="tabular-nums">{x.from} ~ {x.to.slice(5)}</span><span className="tabular-nums text-stone-600">{x.done} / {x.total}일</span><Badge tone={x.done < x.total ? '진행 중' : has ? '완료' : '받을 예정'}>{x.done < x.total ? '진행 중' : has ? '완료' : '서명지 없음'}</Badge></Link></li>; })}</ul></section>}
    </div>
  );
}

function Trade({ records, today, href, selected }: ViewProps) {
  const t = tradeOf(records, today);
  const total = sum(t.receive);
  const parts = [['기한 지남', t.late, 'bg-red-600 text-white'], ['7일 안', t.week, 'bg-orange-400 text-stone-900'], ['그 뒤', t.later, 'bg-stone-100 text-stone-900']] as const;
  const list = (title: string, rows: WorkRecord[], done: string) => (
    <section aria-label={title} className={box}><Head title={title} right={<strong className="text-lg tabular-nums">{won(sum(rows))}</strong>} />
      {rows.length === 0 ? <p className="px-4 py-8 text-center text-sm text-stone-600">남은 것이 없습니다.</p> : <ul className="divide-y divide-stone-100 text-sm">{rows.map((r) => (
        <li key={r.id} className={`flex flex-wrap items-center gap-x-3 gap-y-1 px-4 py-2 ${r.id === selected ? 'bg-orange-50' : ''}`}><Link href={href({ id: r.id })} scroll={false} className="min-w-0 flex-1 basis-32 hover:underline"><strong className="block truncate">{String(r.data.partner ?? r.title)}</strong><span className="block truncate text-xs text-stone-600">{r.data.partner ? r.title : r.due_on}</span></Link><span className="font-semibold tabular-nums">{showValue(field('sales', 'amount')!, r.data.amount)}</span><Due day={r.due_on} today={today} /><Link href={href({ id: r.id, done: '' })} scroll={false} className="inline-flex min-h-9 items-center rounded-lg border border-stone-300 px-2.5 text-xs font-medium hover:border-orange-500">{done}</Link></li>))}</ul>}</section>
  );
  return (
    <div className="space-y-4">
      <section aria-label="받을 돈" className={`${box} p-4`}><div className="mb-2 flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-semibold">받을 돈 {won(total)}</h2><span className="text-xs text-stone-600">줄 돈 {won(sum(t.pay))} · 받고 주면 <strong className={total < sum(t.pay) ? 'text-red-700' : ''}>{won(total - sum(t.pay))}</strong></span></div>
        {total > 0 ? <div className="flex overflow-hidden rounded-xl">{parts.filter(([, n]) => n > 0).map(([name, n, tone]) => <span key={name} className={`min-w-0 px-3 py-2 text-xs ${tone}`} style={{ flex: `${n} 1 5.5rem` }}><span className="block">{name}</span><strong className="block truncate text-sm tabular-nums">{won(n)}</strong></span>)}</div> : <p className="text-sm text-stone-600">받을 돈이 없습니다. 매출을 적으면 여기에 나옵니다.</p>}</section>
      <div className="grid gap-4 @3xl:grid-cols-2">{list('받을 돈 목록', t.receive, '입금 확인')}{list('줄 돈 목록', t.pay, '지급 확인')}</div>
    </div>
  );
}

function Totals({ menu, view, records, href, month, today }: ViewProps & { view: Extract<View, { kind: 'totals' }> }) {
  const dated = (r: WorkRecord) => (typeof r.data.on === 'string' ? r.data.on : r.due_on ?? dayOf(r));
  const mine = view.monthly ? records.filter((r) => dated(r).startsWith(month)) : records.filter((r) => menu !== 'fixed-costs' || !isClosed(r));
  const rows = totalsOf(mine, view.amount, view.by, view.spent);
  const total = rows.reduce((n, r) => n + r.amount, 0);
  const spent = rows.reduce((n, r) => n + r.spent, 0);
  const top = Math.max(1, ...rows.map((r) => Math.max(r.amount, r.spent)));
  const name = menu === 'fixed-costs' ? '한 달 고정비' : menu === 'safety-budget' ? '편성한 예산' : view.monthly ? `${Number(month.slice(5))}월 합계` : '합계';
  const go = (n: number) => href({ m: addMonths(`${month}-01`, n).slice(0, 7) });
  return (
    <div className="space-y-4">
      <section aria-label="금액" className={box}>
        <Head title={name} right={<span className="flex items-center gap-2"><strong className="text-xl tabular-nums">{won(total)}</strong>{view.monthly && <><Link href={go(-1)} aria-label="지난달" className={step}><ChevronLeft aria-hidden className="size-4" /></Link><Link href={go(1)} aria-label="다음 달" className={step}><ChevronRight aria-hidden className="size-4" /></Link></>}</span>} />
        {rows.length === 0 ? <p className="px-4 py-10 text-center text-sm text-stone-600">{records.length ? '이 달에 적은 기록이 없습니다.' : NOTHING}</p> : (
          <ul className="divide-y divide-stone-100">{rows.map((r) => (
            <li key={r.records[0].id} className="grid grid-cols-[minmax(6rem,11rem)_minmax(0,1fr)_auto] items-center gap-3 px-4 py-2.5 text-sm">
              <span className="min-w-0"><strong className="block truncate">{r.records.length === 1 && !view.by ? <Link href={href({ id: r.records[0].id })} scroll={false} className="hover:underline">{r.key}</Link> : r.key}</strong><span className="block truncate text-xs text-stone-600">{view.by ? `${r.records.length}건` : [r.records[0].data.pay_day, r.records[0].data.method].filter(Boolean).join(' · ')}</span></span>
              <span className="space-y-1.5"><Meter percent={(r.amount / top) * 100} tall />{view.spent && <Meter percent={(r.spent / top) * 100} tone={r.spent > r.amount ? 'red' : 'orange'} tall />}</span>
              <span className="text-right tabular-nums"><strong className="block">{won(r.amount)}</strong>{view.spent && <span className={`block text-xs ${r.spent > r.amount ? 'text-red-700' : 'text-stone-600'}`}>쓴 돈 {won(r.spent)}</span>}</span>
            </li>))}</ul>)}
        {view.spent && total > 0 && <p className="border-t border-stone-100 px-4 py-2 text-sm">{won(spent)} 썼습니다({Math.round((spent / total) * 100)}%). {spent <= total ? `${won(total - spent)} 남았습니다.` : <strong className="text-red-700">{won(spent - total)} 더 썼습니다.</strong>}</p>}
      </section>
      {view.by && mine.length > 0 && <section aria-label="내역" className={box}><Head title="내역" /><ul className="divide-y divide-stone-100 text-sm">{[...mine].sort((a, b) => dated(b).localeCompare(dated(a))).slice(0, 30).map((r) => <li key={r.id}><Link href={href({ id: r.id })} scroll={false} className="flex min-h-11 items-center gap-3 px-4 py-1.5 hover:bg-stone-50"><span className="w-20 shrink-0 text-xs tabular-nums text-stone-600">{view.spent ? String(r.data.year ?? '') : dated(r)}</span><span className="min-w-0 flex-1 truncate">{r.title}</span><span className="tabular-nums">{showValue(field(menu, view.amount)!, r.data[view.amount])}</span>{!view.spent && <Badge>{workState(r, today)}</Badge>}</Link></li>)}</ul></section>}
    </div>
  );
}

function Clocks({ view, records, all, today, href, selected }: ViewProps & { view: Extract<View, { kind: 'clock' }> }) {
  const rows = clocks(records, today);
  if (!rows.length) return <None>{NOTHING}</None>;
  return (
    <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,20rem),1fr))] gap-3">
      {rows.map((c) => { const r = c.open ?? c.last!; const check = checkOf(r); const tone = c.open ? toneOf(c.open.due_on, today) : 'gray'; const roster = check && isCheckup(check) ? rosterSummary(readRoster(r.data.roster)) : null; const place = all.find((e) => e.id === c.equipment); const result = String(c.last?.data.result ?? ''); const bad = c.last && ['조치 필요', '불합격', '기준 넘음', '일부 남음'].includes(result); return (
        <li key={c.key} className={`flex flex-col gap-3 rounded-2xl border bg-white p-4 text-sm ${on([c.open?.id, c.last?.id].includes(selected))}`}>
          <Link href={href({ id: r.id })} scroll={false} className="block space-y-3">
            <span className="flex items-start gap-2"><span className="min-w-0 flex-1"><strong className="block text-[15px] leading-snug">{c.title}</strong><span className="block truncate text-xs text-stone-600">{[check && checkDef(check).label !== c.title && checkDef(check).label, place?.title !== c.title && place?.title, r.data.agency ?? r.data.partner].filter(Boolean).join(' · ') || ' '}</span></span>{c.open ? <Due day={c.open.due_on} today={today} /> : <Badge>다음 기한 없음</Badge>}</span>
            <span className="block"><Meter percent={c.percent} tone={tone} tall /><span className="mt-1.5 flex justify-between gap-2 text-xs text-stone-600"><span>지난 {view.how} {c.last?.done_on ?? '기록 없음'}</span><span>다음 {c.open?.due_on ?? '-'}</span></span></span>
          </Link>
          <span className="mt-auto flex flex-wrap items-center gap-2">{result && <Badge tone={bad ? '조치 필요' : result === '확인 중' ? '진행 중' : '완료'}>{`지난 결과 ${result}`}</Badge>}{roster && roster.total > 0 && <Badge tone={roster.done < roster.total ? '받을 예정' : '완료'}>{`${roster.done} / ${roster.total}명 받음`}</Badge>}
            {c.open ? <Link href={href({ id: c.open.id, done: '' })} scroll={false} className="ml-auto inline-flex min-h-9 items-center gap-1 text-xs font-medium text-orange-700 hover:underline"><ClipboardCheck aria-hidden className="size-3.5" />{view.how}한 결과 적기</Link> : <Link href={`${registerPath(r.menu)}?new${check ? `&check=${check}` : ''}`} className="ml-auto inline-flex min-h-9 items-center gap-1 text-xs font-medium text-orange-700 hover:underline"><Plus aria-hidden className="size-3.5" />다음 {view.how} 잡기</Link>}</span>
        </li>); })}
    </ul>
  );
}

function Contacts({ view, records, today, href, selected }: ViewProps & { view: Extract<View, { kind: 'contacts' }> }) {
  if (!records.length) return <None>{NOTHING}</None>;
  return (
    <ul className={cards}>
      {[...records].sort((a, b) => Number(isClosed(a)) - Number(isClosed(b)) || a.title.localeCompare(b.title, 'ko')).map((r) => { const phone = view.call ? String(r.data[view.call] ?? '') : ''; return (
        <li key={r.id} className={`flex flex-col rounded-2xl border bg-white text-sm ${on(r.id === selected)} ${isClosed(r) ? 'opacity-70' : ''}`}>
          <Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className="block flex-1 p-4 pb-2">
            <span className="flex items-center gap-3"><span aria-hidden className="grid size-10 shrink-0 place-items-center rounded-full bg-orange-100 font-bold text-orange-800">{r.title.replace(/^\(주\)|^주식회사\s*/, '')[0]}</span><strong className="min-w-0 flex-1 leading-snug">{r.title}</strong>{isClosed(r) ? <Badge>종료</Badge> : <Due day={r.due_on} today={today} />}</span>
            <span className="mt-3 block space-y-0.5">{shown(r, view.lines).map((i) => <span key={i.key} className="flex gap-2 text-xs"><span className="w-16 shrink-0 text-stone-500">{i.label}</span><span className="min-w-0 flex-1 truncate">{i.text}</span></span>)}</span>
          </Link>
          {phone && <a href={`tel:${phone.replace(/[^\d+]/g, '')}`} className="mx-4 mb-3 inline-flex min-h-10 items-center gap-2 border-t border-stone-100 pt-1 font-medium tabular-nums text-orange-700 hover:underline"><Phone aria-hidden className="size-4" />{phone}</a>}
        </li>); })}
    </ul>
  );
}

function Shelves({ menu, view, records, today, href, selected, files }: ViewProps & { view: Extract<View, { kind: 'shelves' }> }) {
  if (!records.length) return <None>{NOTHING}</None>;
  const order = field(menu, view.by)?.options ?? [];
  const groups = [...new Set(records.map((r) => String(r.data[view.by] ?? '')))].sort((a, b) => Number(!a) - Number(!b) || (order.indexOf(a) - order.indexOf(b)) || a.localeCompare(b, 'ko'));
  const filed = new Set(files.map((f) => f.record_id));
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,18rem),1fr))] items-start gap-3">
      {groups.map((g) => { const list = records.filter((r) => String(r.data[view.by] ?? '') === g); return (
        <section key={g} aria-label={g || '구분 없음'} className={`${box} ${list.length > 10 ? 'col-span-full' : ''}`}><Head title={g || `${field(menu, view.by)?.label ?? '구분'} 없음`} right={<span className="text-sm tabular-nums text-stone-600">{list.length}개</span>} />
          <ul className={`text-sm ${list.length > 10 ? 'grid gap-px bg-stone-100 @xl:grid-cols-2 @4xl:grid-cols-4 [&>li]:bg-white' : 'divide-y divide-stone-100'}`}>{list.map((r) => (
            <li key={r.id}><Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className={`flex items-center gap-3 px-4 py-2.5 ${r.id === selected ? 'bg-orange-50' : 'hover:bg-stone-50'} ${isClosed(r) ? 'text-stone-500' : ''}`}>
              <span className="min-w-0 flex-1"><strong className="flex items-center gap-1.5 font-semibold"><span className="truncate">{r.title}</span>{filed.has(r.id) && <Paperclip aria-label="파일 있음" className="size-3.5 shrink-0 text-stone-400" />}</strong><span className="line-clamp-2 text-xs text-stone-600">{shown(r, view.show).map((i) => i.text).join(' · ')}</span></span>
              {isClosed(r) ? <Badge>{r.status}</Badge> : <Due day={r.due_on} today={today} />}</Link></li>))}</ul></section>); })}
    </div>
  );
}

function Shares({ view, records, href, selected }: ViewProps & { view: Extract<View, { kind: 'shares' }> }) {
  const live = records.filter((r) => !isClosed(r)).sort((a, b) => Number(b.data[view.amount] ?? 0) - Number(a.data[view.amount] ?? 0));
  const total = sum(live, view.amount);
  if (!live.length) return <None>{NOTHING}</None>;
  const tones = ['bg-stone-800', 'bg-orange-600', 'bg-orange-300', 'bg-stone-400', 'bg-stone-300'];
  return (
    <section aria-label="지분" className={box}><Head title={`주식 ${total.toLocaleString('ko-KR')}주`} right={<span className="text-sm text-stone-600">주주 {live.length}명</span>} />
      {total > 0 && <div aria-hidden className="mx-4 mt-4 flex h-9 overflow-hidden rounded-xl">{live.map((r, i) => <span key={r.id} className={tones[Math.min(i, 4)]} style={{ width: `${(Number(r.data[view.amount] ?? 0) / total) * 100}%` }} />)}</div>}
      <ul className="divide-y divide-stone-100 p-1 text-sm">{live.map((r, i) => { const n = Number(r.data[view.amount] ?? 0); return <li key={r.id}><Link href={href({ id: r.id })} scroll={false} className={`flex min-h-12 items-center gap-3 rounded-xl px-3 ${r.id === selected ? 'bg-orange-50' : 'hover:bg-stone-50'}`}><span aria-hidden className={`size-3 rounded ${tones[Math.min(i, 4)]}`} /><strong className="flex-1">{r.title}</strong><span className="tabular-nums text-stone-600">{n ? `${n.toLocaleString('ko-KR')}주` : '주식 수 없음'}</span><strong className="w-16 text-right tabular-nums">{total ? `${((n / total) * 100).toFixed(1).replace(/\.0$/, '')}%` : '-'}</strong></Link></li>; })}</ul></section>
  );
}

function History({ view, records, all, today, href, selected, files }: ViewProps & { view: Extract<View, { kind: 'history' }> }) {
  if (!records.length) return <None>{NOTHING}</None>;
  const open = records.filter((r) => !isClosed(r) && r.due_on).sort((a, b) => a.due_on!.localeCompare(b.due_on!));
  const past = records.filter((r) => !open.includes(r)).sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
  const filed = new Set(files.map((f) => f.record_id));
  const years = [...new Set(past.map((r) => dayOf(r).slice(0, 4)))];
  const line = (r: WorkRecord, day: string, future: boolean) => { const place = all.find((e) => e.id === r.equipment_id); const info = [place && { key: 'e', text: place.title }, ...shown(r, view.show)].filter((x): x is { key: string; text: string } => Boolean(x)); return (
    <li key={r.id} className="relative pb-3 pl-7 last:pb-0"><span aria-hidden className="absolute bottom-0 left-[5px] top-3 w-0.5 bg-stone-200" /><span aria-hidden className={`absolute left-0 top-3.5 size-3 rounded-full ${future ? 'border-[2.5px] border-orange-600 bg-white' : 'bg-stone-600'}`} />
      <Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className={`flex items-start gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${on(r.id === selected)}`}><span className="min-w-0 flex-1"><span className="block text-xs tabular-nums text-stone-600">{formatDay(day)}</span><strong className="flex items-center gap-1.5"><span className="min-w-0">{r.title}</span>{filed.has(r.id) && <Paperclip aria-label="파일 있음" className="size-3.5 shrink-0 text-stone-400" />}</strong>{info.length > 0 && <span className="line-clamp-2 text-xs text-stone-600">{info.map((i) => i.text).join(' · ')}</span>}</span>{future ? <Due day={r.due_on} today={today} /> : <Badge>{workState(r, today)}</Badge>}</Link></li>); };
  return (
    <section aria-label="이력" className={box}>
      {open.length > 0 && <><Head title="앞으로 할 일" right={<span className="text-sm text-stone-600">{open.length}건</span>} /><ul className="p-4">{open.map((r) => line(r, r.due_on!, true))}</ul></>}
      {years.map((y) => <div key={y}><Head title={`${y}년`} right={<span className="text-sm text-stone-600">{past.filter((r) => dayOf(r).startsWith(y)).length}건</span>} /><ul className="p-4">{past.filter((r) => dayOf(r).startsWith(y)).slice(0, 40).map((r) => line(r, dayOf(r), false))}</ul></div>)}
    </section>
  );
}

const LEVEL: Record<string, string> = { 높음: 'bg-red-600 text-white', 보통: 'bg-orange-200 text-orange-900', 낮음: 'border border-stone-300 bg-white text-stone-700' };
export const Level = ({ value }: { value: string }) => <span className={`inline-block shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${LEVEL[value] ?? 'bg-stone-100 text-stone-700'}`}>{value}</span>;
const SQUARE: Record<string, string> = { 높음: 'bg-red-600', 보통: 'bg-orange-200 border border-orange-400', 낮음: 'bg-white border border-stone-300' };
/** 작업별 위험. 네모 하나가 위험요인 하나다. */
export function Risks({ records, all, href, selected }: Pick<ViewProps, 'records' | 'all' | 'href' | 'selected'>) {
  const groups = riskGroups(records);
  if (!groups.length) return <None>아직 적은 위험요인이 없습니다. 작업마다 위험요인을 하나씩 등록하면 여기에 작업별로 모입니다.</None>;
  return (
    <section aria-label="작업별 위험" className={box}><Head title="작업별 위험" right={<span className="flex items-center gap-2 text-xs text-stone-600">{['높음', '보통', '낮음'].map((l) => <span key={l} className="flex items-center gap-1"><span aria-hidden className={`size-3.5 rounded ${SQUARE[l]}`} />{l}</span>)}</span>} />
      <ul className="divide-y divide-stone-100">{groups.map((g) => (
        <li key={g.title}><details open={g.records.some((r) => r.id === selected) || groups.length <= 4}><summary className="flex min-h-14 cursor-pointer flex-wrap items-center gap-3 px-4 py-2 text-sm hover:bg-stone-50"><strong className="min-w-0 flex-1 basis-32">{g.title}</strong><span role="img" aria-label={`높음 ${g.high}건, 전체 ${g.records.length}건`} className="flex flex-wrap gap-1">{g.records.slice(0, 16).map((r) => <span key={r.id} className={`size-4 rounded ${SQUARE[String(r.data.level)] ?? 'bg-stone-200'}`} />)}</span><span className="w-14 text-right text-xs text-stone-600">{g.records.length}건</span></summary>
          <ul className="divide-y divide-stone-100 bg-stone-50 text-sm">{g.records.map((r) => { const action = all.filter((a) => a.source_id === r.id); return (
            <li key={r.id} className="flex flex-wrap items-center gap-2 px-4 py-2"><Link href={href({ id: r.id })} scroll={false} className={`min-w-0 flex-1 basis-40 hover:underline ${r.id === selected ? 'font-semibold text-orange-800' : ''}`}>{String(r.data.hazard ?? r.title)}</Link>{r.data.level ? <Level value={String(r.data.level)} /> : <Badge tone="받을 예정">위험성 정하기</Badge>}
              {action.length ? <Link href={workHref(action[0])} className="text-xs font-medium text-orange-700 underline">개선조치 {isClosed(action[0]) ? '완료' : '진행 중'}</Link> : (r.data.level === '높음' || r.data.allow === '줄여야 함') && !isClosed(r) && <Link href={`${registerPath('risk-actions')}?new&from=${r.id}`} className="inline-flex min-h-8 items-center rounded-lg border border-stone-300 bg-white px-2 text-xs font-medium hover:border-orange-500">개선조치 만들기</Link>}</li>); })}</ul></details></li>))}</ul></section>
  );
}

function Slots({ records, all, today, href, selected, units, month }: ViewProps) {
  const live = ofMenu(records, 'vehicles').filter((r) => !isClosed(r));
  const names = [...new Set([...units.filter((u) => u.quota > 0 && (!u.until_month || u.until_month >= month)).map((u) => u.name), ...live.map((r) => String(r.data.unit ?? '')).filter(Boolean)])];
  const rest = live.filter((r) => !r.data.unit);
  if (!live.length && !names.length) return <None>등록한 차량과 호수가 없습니다. 차량을 등록하거나 주차증 신청서에서 호수별 대수를 적어 주세요.</None>;
  const car = (r: WorkRecord) => (
    <li key={r.id}><Link href={href({ id: r.id })} scroll={false} aria-current={r.id === selected ? 'true' : undefined} className={`flex h-full min-h-32 flex-col items-center justify-center gap-1.5 rounded-b-xl border border-t-0 bg-white p-3 text-center text-sm ${on(r.id === selected)}`}><Car aria-hidden className={`size-8 ${r.data.type === '회사 차량' ? 'text-orange-700' : 'text-stone-500'}`} /><strong>{String(r.data.car_no ?? r.title)}</strong><Badge tone={r.data.type === '회사 차량' ? '예정' : ''}>{String(r.data.type ?? '구분 없음')}</Badge><span className="text-xs text-stone-600">{String(r.data.user ?? '')}</span><Due day={r.due_on && daysBetween(today, r.due_on) <= 60 ? r.due_on : null} today={today} /></Link></li>);
  const grid = 'grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-2.5 p-4';
  return (
    <div className="space-y-3">
      {names.map((name) => { const quota = units.find((u) => u.name === name && (!u.until_month || u.until_month >= month))?.quota ?? 0; const list = live.filter((r) => r.data.unit === name); return (
        <section key={name} aria-label={name} className={box}><Head title={name} right={<strong className={`text-sm tabular-nums ${list.length > quota ? 'text-red-700' : list.length < quota ? 'text-orange-700' : ''}`}>{quota ? `${list.length} / ${quota}대${list.length > quota ? ' · 자리보다 많음' : ''}` : `${list.length}대 · 자리 수를 적지 않음`}</strong>} />
          <ul className={grid}>{list.map(car)}{Array.from({ length: Math.max(0, quota - list.length) }, (_, i) => <li key={i} className="flex min-h-32 flex-col items-center justify-center gap-1 rounded-xl border-[1.5px] border-dashed border-orange-300 bg-orange-50 text-sm font-semibold text-orange-800">빈자리<span className="text-xs font-normal">차량을 열어 호수를 적으세요</span></li>)}</ul></section>); })}
      {rest.length > 0 && <section aria-label="호수가 없는 차량" className={box}><Head title="호수가 없는 차량" right={<span className="text-sm text-stone-600">{rest.length}대</span>} /><ul className={grid}>{rest.map(car)}</ul></section>}
      {all.length > 0 && <p className="text-sm text-stone-600">호수별 대수와 요금은 <Link href="/work/vehicles/parking" className="font-medium text-orange-700 underline">주차증 신청서</Link>에서 바꿉니다.</p>}
    </div>
  );
}

export function WorkView(props: ViewProps): ReactNode {
  const { view } = props;
  switch (view.kind) {
    case 'tiles': return <Tiles {...props} />;
    case 'papers': return <Papers {...props} />;
    case 'bars': return <Bars {...props} view={view} />;
    case 'board': return <Board {...props} view={view} />;
    case 'month': return <Month {...props} />;
    case 'week': return <Week {...props} />;
    case 'trade': return <Trade {...props} />;
    case 'totals': return <Totals {...props} view={view} />;
    case 'clock': return <Clocks {...props} view={view} />;
    case 'contacts': return <Contacts {...props} view={view} />;
    case 'shelves': return <Shelves {...props} view={view} />;
    case 'shares': return <Shares {...props} view={view} />;
    case 'history': return <History {...props} view={view} />;
    case 'risks': return <Risks {...props} />;
    case 'slots': return <Slots {...props} />;
  }
}
