import { CalendarDays, Plus } from 'lucide-react';
import Link from 'next/link';
import { MonthCard } from '@/components/office/month-card';
import { QuickAdd } from '@/components/office/quick-add';
import { TaskTable } from '@/components/office/task-table';
import { Lines, Metrics, PageHead, Panel } from '@/components/ui/board';
import { Loading } from '@/components/ui/split-view';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { REGISTERS, type Register } from '@/config/registers';
import { requireUser } from '@/lib/auth';
import { buildCalendar, calendarDays, isMonth } from '@/lib/calendar';
import { isDate } from '@/lib/company';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { readHolidays } from '@/lib/leave-data';
import { isLegal, monthRate, pickItems, recentDone, screenOf } from '@/lib/office';
import { createClient } from '@/lib/supabase/server';
import { readBoard } from '@/lib/task-data';
import { itemHref, urgency } from '@/lib/tasks';
import { workHref } from '@/lib/work';
import { readWork } from '@/lib/work-data';

const TOP = 9;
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
  const count = (f: Parameters<typeof pickItems>[1]) => pickItems(board, f, today).length;
  const main = [...board.overdue, ...board.now];
  const legal = [...board.overdue, ...board.now, ...board.soon, ...board.later].filter((i) => isLegal(i, LEGAL)).sort((a, b) => a.by.localeCompare(b.by)).slice(0, 5);
  const papers = records.filter((r) => r.paper === '받을 예정');
  const rate = monthRate(board, records, today);
  return (
    <>
      <PageHead title={`${name} 님, ${greeting()}`} sub={<>{formatDay(today)} · 오늘 할 일 <strong>{count('today')}건</strong>{board.overdue.length > 0 && <>, 기한 초과 <strong className="text-red-700">{board.overdue.length}건</strong>을 먼저 확인하세요</>}</>}
        actions={<><Link href="/tasks" className={secondaryButton}><CalendarDays aria-hidden className="size-4" />일정 보기</Link><Link href="/tasks?new" className={primaryButton}><Plus aria-hidden className="size-4" />업무 등록</Link></>} />
      <Metrics label="오늘의 숫자" items={[
        { label: '오늘 할 일', value: count('today'), unit: '건', note: '시작일이 된 일', href: '/tasks?f=today' },
        { label: '긴급 업무', value: count('urgent'), unit: '건', note: '위험 높음·3일 안', href: '/tasks?f=urgent', alert: true },
        { label: '기한 초과', value: count('overdue'), unit: '건', note: '먼저 처리', href: '/tasks?f=overdue', alert: true },
        { label: '7일 안 일정·마감', value: count('week'), unit: '건', note: '오늘부터', href: '/tasks?f=week' },
        { label: '받을 서류', value: papers.length, unit: '건', note: '종이 서류', href: '/work?state=paper' },
        { label: '이번 달 완료율', value: rate.percent ?? '-', unit: rate.percent === null ? '' : '%', note: `${rate.done} / ${rate.total}건`, percent: rate.percent ?? 0, href: '/tasks?f=done' },
      ]} />
      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-4">
          <Panel title="오늘의 주요 업무" note={`${main.length}건 · 급한 순서`} more={{ href: '/tasks?f=open', label: '전체 업무 보기' }}>
            <TaskTable items={main.slice(0, TOP)} today={today} empty="지금 할 일이 없습니다." dept />
          </Panel>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <Panel title="법정업무 기한" note="가까운 순서" more={{ href: '/tasks?f=open', label: '전체 보기' }}>
              <Lines empty="등록한 법정 기한이 없습니다." items={legal.map((i) => ({ key: i.ref, href: itemHref(i), title: i.title, sub: screenOf(i)?.label, right: i.by, badge: urgency(i, today) }))} />
            </Panel>
            <Panel title="받을 서류" note={`${papers.length}건`} more={{ href: '/work?state=paper', label: '전체 보기' }}>
              <Lines empty="받을 예정인 종이 서류가 없습니다." items={papers.slice(0, 5).map((r) => ({ key: r.id, href: workHref(r), title: r.title, sub: (REGISTERS[r.menu] as Register).label, right: r.due_on ?? undefined }))} />
            </Panel>
          </div>
          <Panel title="최근 처리한 일" more={{ href: '/tasks?f=done', label: '이번 달 완료' }}>
            <Lines empty="아직 처리한 일이 없습니다." items={recentDone(board, records, 5).map((r) => ({ key: r.key, href: r.href, title: r.title, sub: r.label, right: r.day }))} />
          </Panel>
        </div>
        <div className="grid min-w-0 grid-cols-1 items-start gap-4 md:grid-cols-2 xl:grid-cols-1">
          <MonthCard month={month} day={day} today={today} days={buildCalendar(month, board, holidays)} />
          <Panel title="빠른 업무등록"><QuickAdd today={today} /></Panel>
          <Panel title="중요 이메일" note="연결 전">
            <div className="space-y-1 px-4 py-3 text-sm"><p>회사 메일을 아직 연결하지 않아 보여줄 메일이 없습니다.</p>
              <p className="text-stone-600">그동안 메일로 온 일은 <Link href="/tasks?new" className="font-medium text-orange-700 underline">할 일로 등록</Link>해 두면 기한을 챙길 수 있습니다.</p></div>
          </Panel>
        </div>
      </div>
    </>
  );
}

async function Home({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  if (user.role === 'admin') return <AdminHome name={user.name.split('@')[0]} params={await searchParams} />;
  const { data } = await (await createClient()).from('documents').select('id, title, doc_no, issued_on').eq('status', 'issued').order('issued_at', { ascending: false }).limit(10);
  return (
    <>
      <PageHead title={`${user.name.split('@')[0]} 님, ${greeting()}`} sub={formatDay(todayInSeoul())} />
      <Panel title="최근 발행 문서" more={{ href: '/documents', label: '전체 보기' }}>
        <Lines empty="발행한 문서가 없습니다." items={(data ?? []).map((d) => ({ key: d.id, href: `/documents?id=${d.id}`, title: d.title, sub: d.doc_no ?? undefined, right: d.issued_on }))} />
      </Panel>
    </>
  );
}

export default function HomePage(props: { searchParams: Params }) {
  return <div className="mx-auto max-w-[90rem]" data-page="home"><Loading><Home {...props} /></Loading></div>;
}
