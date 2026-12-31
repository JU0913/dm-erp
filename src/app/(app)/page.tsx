import { CalendarDays, Plus } from 'lucide-react';
import Link from 'next/link';
import { MonthCard } from '@/components/office/month-card';
import { QuickAdd } from '@/components/office/quick-add';
import { TaskTable } from '@/components/office/task-table';
import { TbmAuto } from '@/components/work/tbm-auto';
import { Lines, Metrics, PageHead, Panel } from '@/components/ui/board';
import { Loading } from '@/components/ui/split-view';
import { fitPage, primaryButton, secondaryButton } from '@/components/ui/styles';
import { REGISTERS, type Register } from '@/config/registers';
import { requireUser } from '@/lib/auth';
import { buildCalendar, calendarDays, entriesOf, isMonth } from '@/lib/calendar';
import { readGoogle } from '@/lib/calendar-sync';
import { isDate } from '@/lib/company';
import { addDays, addMonths, formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { readHolidays } from '@/lib/leave-data';
import { isLegal, monthRate, pickItems, recentDone, screenOf } from '@/lib/office';
import { createClient } from '@/lib/supabase/server';
import { readBoard } from '@/lib/task-data';
import { byDday, dday, itemHref } from '@/lib/tasks';
import { byUrgency, isClosed, workHref } from '@/lib/work';
import { readWork } from '@/lib/work-data';

const TOP = 18; // 큰 화면에서 카드에 들어갈 수 있는 최대 줄 수
const LINES = 10;
const LEGAL = new Set((Object.entries(REGISTERS) as [string, Register][]).filter(([, r]) => r.legal).map(([k]) => k));
type Params = Promise<{ m?: string; day?: string }>;

function greeting() {
  const hour = Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'Asia/Seoul' }).format(new Date()));
  return hour < 5 || hour >= 18 ? '수고 많으셨습니다' : hour < 12 ? '좋은 아침입니다' : '좋은 오후입니다';
}

async function AdminHome({ name, params }: { name: string; params: Awaited<Params> }) {
  const today = todayInSeoul();
  const supabase = await createClient();
  const records = await readWork(supabase);
  const board = await readBoard(supabase, today, records);
  const day = params.day && isDate(params.day) ? params.day : today;
  const month = isMonth(params.m) ? params.m : day.slice(0, 7);
  const days = calendarDays(month);
  const holidays = await readHolidays(supabase, days[0], days.at(-1)!);
  const google = await readGoogle(supabase);
  // 달력 아래에 놓을 앞으로 한 달의 휴일, 일정, 마감. 오늘 것은 '오늘의 주요 업무'에 있다.
  const until = addDays(today, 31);
  const [ahead, off] = [[today.slice(0, 7), addMonths(`${today.slice(0, 7)}-01`, 1).slice(0, 7)], await readHolidays(supabase, today, addDays(today, 75))];
  const upcoming = ahead.flatMap((m) => buildCalendar(m, board, off, google)).filter((d) => d.inMonth && d.day > today && d.day <= until).flatMap((d) => {
    const right = `${Number(d.day.slice(5, 7))}.${Number(d.day.slice(8))}`;
    return [...(d.holiday ? [{ key: `${d.day}-off`, href: `/?day=${d.day}`, title: `${d.holiday} (쉬는 날)`, right }] : []), ...entriesOf(d).map((e) => ({ key: `${d.day}-${e.key}`, href: e.href, title: e.title, right }))];
  }).slice(0, LINES);
  const count = (f: Parameters<typeof pickItems>[1]) => pickItems(board, f, today).length;
  const main = [...board.overdue, ...board.now].sort(byDday);
  // 시작일이 안 된 일은 숫자에 세지 않고, 자리가 남을 때만 아래에 이어서 보여준다.
  const next = main.length < TOP - 1 ? [...board.soon, ...board.later].slice(0, Math.min(8, TOP - 1 - main.length)) : [];
  const legal = [...board.overdue, ...board.now, ...board.soon, ...board.later].filter((i) => isLegal(i, LEGAL)).sort((a, b) => a.by.localeCompare(b.by)).slice(0, LINES);
  const papers = records.filter((r) => r.paper === '받을 예정').sort(byUrgency);
  const tbm = records.find((r) => r.menu === 'tbm' && r.due_on === today && !isClosed(r));
  const rate = monthRate(board, records, today);
  return (
    <div className={fitPage}>
      <TbmAuto />
      <PageHead title={`${name} 님, ${greeting()}`} sub={<>{formatDay(today)} · 오늘 할 일 <strong>{count('today')}건</strong>{board.overdue.length > 0 && <> · <Link href="/tasks?f=overdue" className="hover:underline">기한 초과 <strong className="text-red-700">{board.overdue.length}건</strong></Link></>}{tbm && <> · 오늘 TBM <Link href="/work/tbm" className="font-semibold text-orange-700 hover:underline">{tbm.title}</Link></>}</>}
        actions={<><Link href="/tasks" className={secondaryButton}><CalendarDays aria-hidden className="size-4" />일정 보기</Link><Link href="/tasks?new" className={primaryButton}><Plus aria-hidden className="size-4" />업무 등록</Link></>} />
      {/* 오른쪽 두 줄은 세 칸씩이고 옆 카드끼리 높이가 같다. 맨 윗줄은 달력 높이에 법정업무 기한을 맞춘다. 낮은 창에서는 다가오는 일정을 빼고 빠른 업무등록이 두 칸을 쓴다. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 fit:min-h-0 fit:flex-1 fit:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_20rem] fit:grid-rows-[minmax(0,1fr)_minmax(5.75rem,auto)_minmax(5.75rem,auto)] fit:gap-3 2xl:fit:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_23rem] tall:grid-rows-[auto_minmax(0,1fr)_auto]" data-part="home">
        <div className="min-w-0 space-y-4 md:col-span-2 fit:col-span-1 fit:row-span-3 fit:flex fit:min-h-0 fit:flex-col fit:space-y-0">
          <Metrics label="오늘의 숫자" items={[
            { label: '오늘 할 일', value: count('today'), unit: '건', note: '시작일이 된 일', href: '/tasks?f=today' },
            { label: '긴급 업무', value: count('urgent'), unit: '건', note: '위험 높음·3일 안', href: '/tasks?f=urgent', alert: true },
            { label: '이번 달 완료율', value: rate.percent ?? '-', unit: rate.percent === null ? '' : '%', note: `${rate.done} / ${rate.total}건`, percent: rate.percent ?? 0, href: '/tasks?f=done' },
          ]} />
          <Panel className="fit:flex-1" title="오늘의 주요 업무" note={`${main.length}건 · 기한 순서`} more={{ href: '/tasks?f=open', label: '전체 업무 보기' }}>
            <TaskTable items={main.slice(0, TOP)} next={next} today={today} empty="지금 할 일이 없습니다." dept />
          </Panel>
        </div>
        <Panel title="법정업무 기한" note="가까운 순서" className="fit:col-start-2 fit:row-start-1" more={{ href: '/tasks?f=open', label: '전체 보기' }}>
          <Lines base={5} empty="등록한 법정 기한이 없습니다." items={legal.map((i) => ({ key: i.ref, href: itemHref(i), title: i.title, sub: screenOf(i)?.label, right: i.by, badge: dday(i, today) }))} />
        </Panel>
        <Panel title="받을 서류" note={`${papers.length}건`} className="fit:col-start-2 fit:row-start-2" more={{ href: '/work?state=paper', label: '전체 보기' }}>
          <Lines base={5} empty="받을 예정인 종이 서류가 없습니다." items={papers.slice(0, LINES).map((r) => ({ key: r.id, href: workHref(r), title: r.title, sub: (REGISTERS[r.menu] as Register).label, right: r.due_on ?? undefined }))} />
        </Panel>
        <Panel title="최근 처리한 일" className="fit:col-start-2 fit:row-start-3" more={{ href: '/tasks?f=done', label: '이번 달' }}>
          <Lines base={5} empty="아직 처리한 일이 없습니다." items={recentDone(board, records, LINES).map((r) => ({ key: r.key, href: r.href, title: r.title, sub: r.label, right: r.day }))} />
        </Panel>
        <MonthCard className="fit:col-start-3 fit:row-start-1" month={month} day={day} today={today} days={buildCalendar(month, board, holidays, google)} />
        <Panel title="다가오는 일정" note="한 달 안" className="fit:hidden tall:flex tall:col-start-3 tall:row-start-2" more={{ href: '/tasks', label: '전체 보기' }}>
          <Lines base={5} empty="한 달 안에 잡힌 일정이 없습니다." items={upcoming} />
        </Panel>
        <Panel title="빠른 업무등록" className="fit:col-start-3 fit:row-start-2 fit:row-span-2 tall:row-span-1 tall:row-start-3"><QuickAdd today={today} off={off.map((h) => h.day)} /></Panel>
      </div>
    </div>
  );
}

async function Home({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  if (user.role === 'admin') return <AdminHome name={user.name.split('@')[0]} params={await searchParams} />;
  const { data } = await (await createClient()).from('documents').select('id, title, doc_no, issued_on').eq('status', 'issued').order('issued_at', { ascending: false }).limit(16);
  return (
    <div className={fitPage}>
      <PageHead title={`${user.name.split('@')[0]} 님, ${greeting()}`} sub={formatDay(todayInSeoul())} />
      <Panel title="최근 발행 문서" className="fit:flex-1" more={{ href: '/documents', label: '전체 보기' }}>
        <Lines base={5} empty="발행한 문서가 없습니다." items={(data ?? []).map((d) => ({ key: d.id, href: `/documents?id=${d.id}`, title: d.title, sub: d.doc_no ?? undefined, right: d.issued_on }))} />
      </Panel>
    </div>
  );
}

export default function HomePage(props: { searchParams: Params }) {
  return <div data-page="home"><Loading><Home {...props} /></Loading></div>;
}
