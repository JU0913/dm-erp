import { AlarmClock, CalendarDays, CircleCheckBig, ListTodo, Reply, Scale, Users, Wrench } from 'lucide-react';
import Link from 'next/link';
import { AddTask } from '@/components/office/add-task';
import { MonthCard } from '@/components/office/month-card';
import { TaskList } from '@/components/office/task-list';
import { TbmAuto } from '@/components/work/tbm-auto';
import { areaGap, Card, cardGap, pagePad, PageTitle, Rows, Stats } from '@/components/ui/blocks';
import { Loading } from '@/components/ui/split-view';
import { secondaryButton } from '@/components/ui/styles';
import { Tabs } from '@/components/ui/tabs';
import { REGISTERS, type Register } from '@/config/registers';
import { requireUser } from '@/lib/auth';
import { buildCalendar, calendarDays, entriesOf, isMonth } from '@/lib/calendar';
import { readGoogle } from '@/lib/calendar-sync';
import { isDate } from '@/lib/company';
import { addDays, addMonths, formatDay, shortDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { readHolidays } from '@/lib/leave-data';
import { isLegal, monthRate, pickItems, recentDone } from '@/lib/office';
import { createClient } from '@/lib/supabase/server';
import { readBoard } from '@/lib/task-data';
import { byDday, itemHref, type Item } from '@/lib/tasks';
import { byUrgency, isClosed, needsAction, ofMenu, workHref } from '@/lib/work';
import { readWork } from '@/lib/work-data';

/** 처음에 보여줄 줄 수. 나머지는 전체 보기에서 본다. */
const LIMIT = 7;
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
  // 달력 아래에 놓을 앞으로 한 달의 휴일과 일정. 할 일의 마감은 왼쪽 목록에 있어 여기에 다시 적지 않는다.
  const until = addDays(today, 31);
  const [ahead, off] = [[today.slice(0, 7), addMonths(`${today.slice(0, 7)}-01`, 1).slice(0, 7)], await readHolidays(supabase, today, until)];
  const upcoming = ahead.flatMap((m) => buildCalendar(m, board, off, google)).filter((d) => d.inMonth && d.day > today && d.day <= until).flatMap((d) => [
    ...(d.holiday ? [{ key: `${d.day}-off`, href: `/?m=${d.day.slice(0, 7)}&day=${d.day}`, title: `${d.holiday} (쉬는 날)`, right: shortDay(d.day) }] : []),
    ...entriesOf(d).filter((e) => e.kind !== 'task').map((e) => ({ key: `${d.day}-${e.key}`, href: e.href, title: e.title, right: shortDay(d.day) })),
  ]).slice(0, 3);
  const count = (f: Parameters<typeof pickItems>[1]) => pickItems(board, f, today).length;
  const main = [...board.overdue, ...board.now].sort(byDday);
  const next = [...board.soon, ...board.later].sort(byDday);
  const waiting = ofMenu(records, 'requests').filter((r) => !isClosed(r)).sort(byUrgency);
  const requests = waiting.map((r): Item => ({ ref: `work:${r.id}`, title: r.title, risk: r.risk, from: r.due_on ?? today, by: r.due_on ?? today, due: r.due_on ?? today, href: workHref(r), menu: r.menu }));
  const legal = [...main, ...next].filter((i) => isLegal(i, LEGAL)).sort((a, b) => a.by.localeCompare(b.by) || Number(b.risk === '높음') - Number(a.risk === '높음'));
  const papers = records.filter((r) => r.paper === '받을 예정').sort(byUrgency);
  const done = recentDone(board, records, 3);
  const tbm = records.find((r) => r.menu === 'tbm' && r.due_on === today && !isClosed(r));
  const late = waiting.filter((r) => r.due_on && r.due_on < today).length;
  const fix = records.filter((r) => needsAction(r, records)).length;
  const rate = monthRate(board, records, today);
  // 저장된 기록에서 센 것만 적는다. AI가 쓴 글이 아니다.
  const brief = [
    ...(board.overdue.length ? [{ key: 'overdue', href: '/tasks?f=overdue', icon: AlarmClock, text: `기한 초과 ${board.overdue.length}건`, alert: true }] : []),
    ...(late ? [{ key: 'late', href: '/work/requests?state=overdue', icon: Reply, text: `회신이 늦어진 요청 ${late}건`, alert: true }] : []),
    ...(fix ? [{ key: 'fix', href: '/work?state=action', icon: Wrench, text: `조치가 필요한 점검 ${fix}건`, alert: true }] : []),
    ...(legal[0] ? [{ key: 'legal', href: itemHref(legal[0]), icon: Scale, text: `가장 가까운 법정 기한은 ${legal[0].title}, ${shortDay(legal[0].by)}`, alert: false }] : []),
    ...(tbm ? [{ key: 'tbm', href: '/work/tbm', icon: Users, text: `오늘 TBM 주제는 ${tbm.title}`, alert: false }] : []),
  ];
  return (
    <div className={pagePad}>
      <TbmAuto />
      <PageTitle title={`${name} 님, ${greeting()}`} sub={formatDay(today)} actions={<><Link href="/tasks" className={secondaryButton}><CalendarDays aria-hidden className="size-4" />일정 보기</Link><AddTask today={today} /></>} />
      <div className={`grid grid-cols-1 items-start ${areaGap} xl:grid-cols-[minmax(0,1fr)_22rem] 2xl:grid-cols-[minmax(0,1fr)_25rem]`}>
        <div className={`grid min-w-0 grid-cols-1 ${areaGap}`}>
          <Stats label="오늘의 숫자" items={[
            { label: '오늘 할 일', value: count('today'), unit: '건', note: '시작일이 된 일', href: '/tasks?f=today', icon: ListTodo },
            { label: '긴급 업무', value: count('urgent'), unit: '건', note: '중요도 높음·3일 안', href: '/tasks?f=urgent', icon: AlarmClock, alert: true },
            { label: '이번 달 완료율', value: rate.percent ?? '-', unit: rate.percent === null ? '' : '%', note: `${rate.done} / ${rate.total}건`, percent: rate.percent ?? 0, href: '/tasks?f=done', icon: CircleCheckBig },
          ]} />
          <Tabs label="업무 목록" first={main.length || !next.length ? 'main' : 'next'} tabs={[
            { key: 'main', label: '오늘의 주요 업무', count: main.length, panel: <TaskList items={main} today={today} limit={LIMIT} empty="지금 할 일이 없습니다. '다가오는 업무'에서 다음 일을 볼 수 있습니다." more="/tasks?f=open" /> },
            { key: 'next', label: '다가오는 업무', count: next.length, panel: <TaskList items={next} today={today} limit={LIMIT} empty="아직 시작하지 않은 일이 없습니다." more="/tasks?f=open" /> },
            { key: 'wait', label: '회신 대기', count: requests.length, panel: <TaskList items={requests} today={today} limit={LIMIT} empty="회신을 기다리는 요청이 없습니다. 법무사, 세무사, 점검업체에 맡긴 일은 거래처·고객관리의 '외부기관 요청·회신'에 적으면 여기에 나옵니다." more="/work/requests" column={{ label: '요청한 기관', of: Object.fromEntries(waiting.map((r) => [`work:${r.id}`, String(r.data.partner ?? '')])) }} /> },
          ]} />
          <Card title="법정업무 기한" note={`${legal.length}건 · 가까운 순서`} more={{ href: '/tasks?f=open', label: '전체 보기' }} empty={legal.length ? undefined : '등록한 법정 기한이 없습니다'}>
            <TaskList items={legal.slice(0, 5)} today={today} limit={5} />
          </Card>
        </div>
        <div className={`grid min-w-0 grid-cols-1 items-start ${cardGap} md:grid-cols-2 xl:grid-cols-1`}>
          <Card title="오늘 브리핑" note="저장된 기록 기준" className="md:col-span-2 xl:col-span-1" empty={brief.length ? undefined : '급히 챙길 일이 없습니다'}>
            <ul className="px-2 py-2">{brief.map(({ icon: Icon, ...b }) => <li key={b.key}><Link href={b.href} className="flex min-h-10 items-start gap-3 rounded-xl px-3 py-2 text-sm hover:bg-orange-50"><Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${b.alert ? 'text-red-700' : 'text-stone-500'}`} /><span className={b.alert ? 'font-medium text-red-800' : ''}>{b.text}</span></Link></li>)}</ul>
          </Card>
          <MonthCard month={month} day={day} today={today} days={buildCalendar(month, board, holidays, google)} upcoming={upcoming} />
          <div className={`grid min-w-0 grid-cols-1 ${cardGap}`}>
            <Card title="기다리는 회신·서류">
              <Rows items={[
                { key: 'wait', href: '/work/requests', title: '외부기관 회신', right: waiting.length ? `${waiting.length}건${late ? ` · 늦어진 것 ${late}건` : ''}` : '없음' },
                { key: 'paper', href: '/work?state=paper', title: '받을 서류', right: papers.length ? `${papers.length}건` : '없음' },
              ]} />
            </Card>
            <Card title="최근 완료 업무" more={{ href: '/tasks?f=done', label: '이번 달' }} empty={done.length ? undefined : '아직 없습니다'}>
              <Rows items={done.map((r) => ({ key: r.key, href: r.href, title: r.title, right: r.day.slice(0, 4) === today.slice(0, 4) ? shortDay(r.day) : r.day }))} />
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

async function Home({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  if (user.role === 'admin') return <AdminHome name={user.name.split('@')[0]} params={await searchParams} />;
  const { data } = await (await createClient()).from('documents').select('id, title, doc_no, issued_on').eq('status', 'issued').order('issued_at', { ascending: false }).limit(16);
  return (
    <div className={pagePad}>
      <PageTitle title={`${user.name.split('@')[0]} 님, ${greeting()}`} sub={formatDay(todayInSeoul())} />
      <Card title="최근 발행 문서" more={{ href: '/documents', label: '전체 보기' }} empty={data?.length ? undefined : '발행한 문서가 없습니다'}>
        <Rows items={(data ?? []).map((d) => ({ key: d.id, href: `/documents?id=${d.id}`, title: d.title, sub: d.doc_no ?? undefined, right: shortDay(d.issued_on) }))} />
      </Card>
    </div>
  );
}

export default function HomePage(props: { searchParams: Params }) {
  return <div data-page="home"><Loading><Home {...props} /></Loading></div>;
}
