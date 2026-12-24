import { Plus } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { TaskTable } from '@/components/office/task-table';
import { BarRows, Lines, Metrics, PageHead, Panel } from '@/components/ui/board';
import { Loading } from '@/components/ui/split-view';
import { card, fitPage, primaryButton } from '@/components/ui/styles';
import { menuGroups, registersOf, visibleNodes, isFolder, type MenuNode } from '@/config/menu';
import { registerPath, REGISTERS, type Register } from '@/config/registers';
import { requireUser } from '@/lib/auth';
import { isEvent } from '@/lib/calendar';
import { readDept } from '@/lib/dept-data';
import { addDays, formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { progressOfMenus, recentDone, screenOf } from '@/lib/office';
import { createClient } from '@/lib/supabase/server';
import { readBoard } from '@/lib/task-data';
import { byDday, dday, itemHref } from '@/lib/tasks';
import { ofMenu, workHref } from '@/lib/work';
import { readWork } from '@/lib/work-data';

type Props = { params: Promise<{ id: string }> };
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  return { title: `${menuGroups.find((g) => g.id === id)?.label ?? '현황'} | 디엠 ERP` };
}
const leaves = (nodes: MenuNode[]): { href: string; label: string }[] => nodes.flatMap((n) => (isFolder(n) ? leaves(n.nodes) : [n]));

async function Dept({ params }: Props) {
  const { id } = await params;
  const group = menuGroups.find((g) => g.id === id);
  if (!group) notFound();
  const user = await requireUser();
  if (user.role !== 'admin') {
    return (
      <div className="mx-auto max-w-2xl"><PageHead title={group.label} />
        <ul className={`${card} space-y-1`}>{leaves(visibleNodes(group.nodes, user.role)).map((l) => <li key={l.href}><Link href={l.href} className="inline-flex min-h-10 items-center text-sm font-medium text-orange-700 hover:underline">{l.label}</Link></li>)}</ul></div>
    );
  }
  const today = todayInSeoul();
  const supabase = await createClient();
  const records = await readWork(supabase);
  const board = await readBoard(supabase, today, records);
  const view = await readDept(id, { supabase, today, board, records });
  const menus = registersOf(id);
  const tasks = menus.filter((m) => (REGISTERS[m] as Register).kind === 'task' && ofMenu(records, m).length > 0);
  const main = [...view.soon].sort(byDday).slice(0, 16);
  const near = view.open.filter((i) => !isEvent(i) && i.by >= today && i.by <= addDays(today, 60)).sort((a, b) => a.by.localeCompare(b.by)).slice(0, 12);
  const files = records.filter((r) => (menus as string[]).includes(r.menu) && r.paper === '받음').sort((a, b) => b.updated_at.localeCompare(a.updated_at)).slice(0, 10);
  const isRepair = id === 'repair'; // 정비사업은 분야별 진행이 메뉴별 진행을 대신한다
  return (
    <div className={fitPage}>
      <PageHead title={group.label} sub={<>{formatDay(today)} · 미완료 <strong>{view.open.length}건</strong>{view.late > 0 && <>, 기한 초과 <strong className="text-red-700">{view.late}건</strong></>}{view.rate.percent !== null && <> · 이번 달 완료율 <strong>{view.rate.percent}%</strong> ({view.rate.done}/{view.rate.total}건)</>}</>}
        actions={
          <details className="relative">
            <summary className={`${primaryButton} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}><Plus aria-hidden className="size-4" />업무 등록</summary>
            <ul className="thin-scroll absolute right-0 z-10 mt-1 max-h-80 w-64 overflow-y-auto rounded-2xl border border-stone-200 bg-white p-1.5 shadow-lg">
              {menus.map((m) => <li key={m}><Link href={`${registerPath(m)}?new`} className="flex min-h-9 items-center rounded-xl px-3 text-sm hover:bg-orange-50">{REGISTERS[m].label}</Link></li>)}
            </ul>
          </details>
        } />
      <Metrics label={`${group.label} 핵심 숫자`} items={view.metrics} />
      {/* 위: 할 일과 기한, 아래: 진행과 이력. 넉넉한 창에서는 네 칸 두 줄이 한 화면에 들어간다. */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 fit:min-h-0 fit:flex-1 fit:grid-cols-4 fit:grid-rows-[minmax(0,1.3fr)_minmax(0,1fr)] fit:gap-3">
        <Panel className="md:col-span-2" title="주요 업무" note="30일 안에 시작하는 일까지" more={{ href: `/tasks?f=open&dept=${id}`, label: '전체 보기' }}>
          <TaskTable base={10} items={main} today={today} empty="30일 안에 할 일이 없습니다." />
        </Panel>
        <Panel title="임박 일정" note="가까운 순서" more={{ href: '/tasks', label: '달력' }}>
          <Lines base={7} empty="60일 안에 끝낼 일이 없습니다." items={near.map((i) => ({ key: i.ref, href: itemHref(i), title: i.title, sub: `${screenOf(i)?.label ?? ''} · ${i.by}`, badge: dday(i, today) }))} />
        </Panel>
        <Panel title="확인 필요" note={view.checks.length ? `${view.checks.length}건` : undefined}>
          <Lines base={8} scroll empty="확인할 것이 없습니다." items={view.checks} />
        </Panel>
        {view.special && <Panel className={isRepair ? 'fit:col-span-2' : ''} title={view.special.title} note={view.special.note} more={{ href: view.special.href, label: '자세히' }}><BarRows rows={view.special.rows} empty={view.special.empty} /></Panel>}
        {!isRepair && <Panel title="메뉴별 진행" note="완료 / 전체" more={{ href: `/work?dept=${id}`, label: '전체 보기' }}>
          <BarRows empty="아직 등록한 업무가 없습니다." rows={tasks.map((m) => { const p = progressOfMenus(records, [m]); return { key: m, label: REGISTERS[m].label, text: `${p.done} / ${p.total}건`, percent: p.percent, href: `${registerPath(m)}?state=open` }; })} />
        </Panel>}
        <Panel title="최근 처리 이력" more={{ href: `/tasks?f=done&dept=${id}`, label: '이번 달' }}>
          <Lines empty="아직 처리한 일이 없습니다." items={recentDone(board, records, 10, id).map((r) => ({ key: r.key, href: r.href, title: r.title, sub: r.label, right: r.day }))} />
        </Panel>
        <Panel title="관련 서류" note="보관 위치" more={{ href: `/work?dept=${id}`, label: '관리대장' }}>
          <Lines empty="받아 둔 종이 서류가 없습니다." items={files.map((r) => ({ key: r.id, href: workHref(r), title: r.title, sub: REGISTERS[r.menu].label, right: r.paper_place }))} />
        </Panel>
      </div>
    </div>
  );
}
export default function DeptPage(props: Props) { return <Loading><Dept {...props} /></Loading>; }
