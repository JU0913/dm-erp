import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { SimpleForm, SimpleList } from '@/components/office/simple-tasks';
import { Empty, PageHead, Panel } from '@/components/ui/board';
import { ConfirmButton } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { input, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { everyText } from '@/lib/repeats';
import { simpleDone, simpleOpen } from '@/lib/simple';
import { createClient } from '@/lib/supabase/server';
import { readBoard, readRepeats } from '@/lib/task-data';
import { deleteSimple, stopRepeat } from '../simple-actions';

export const metadata: Metadata = { title: '간단 할 일 | 디엠 ERP' };
type Params = Promise<{ v?: string; q?: string; m?: string }>;
const PATH = '/tasks/simple';

async function Simple({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { v, q = '', m } = await searchParams;
  const view = v === 'done' || v === 'repeat' ? v : 'open';
  const today = todayInSeoul();
  const supabase = await createClient();
  const [board, repeats] = await Promise.all([readBoard(supabase, today), readRepeats(supabase)]);
  const [open, done, alive] = [simpleOpen(board), simpleDone(board), repeats.filter((r) => !r.ended_on)];
  const months = [...new Set(done.map((d) => d.done_on.slice(0, 7)))].sort().reverse();
  const shown = done.filter((d) => (!m || d.done_on.startsWith(m)) && d.title.toLowerCase().includes(q.trim().toLowerCase()));
  const tab = (key: string, label: string, n: number) => <Link href={key === 'open' ? PATH : `${PATH}?v=${key}`} aria-current={view === key ? 'page' : undefined} className={`inline-flex min-h-9 items-center gap-1.5 rounded-lg px-3 ${view === key ? 'bg-stone-800 font-semibold text-white' : 'hover:bg-stone-100'}`}>{label} <span className="tabular-nums opacity-70">{n}</span></Link>;
  return (
    <div className="max-w-4xl">
      <PageHead title="간단 할 일" actions={<nav aria-label="보기" className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5 text-sm">{tab('open', '할 것', open.length)}{tab('done', '끝낸 것', done.length)}{tab('repeat', '되풀이', alive.length)}</nav>} />
      {view === 'open' && <Panel title="할 것" note="체크하면 끝납니다"><SimpleForm today={today} /><SimpleList items={open} today={today} empty="할 것이 없습니다." /></Panel>}
      {view === 'done' && (
        <Panel title="끝낸 것" note={`${shown.length}건`} aside={<form action={PATH} className="flex gap-2 py-1.5"><input type="hidden" name="v" value="done" />
          <select name="m" defaultValue={m ?? ''} aria-label="끝낸 달" className={`${input} !w-32`}><option value="">모든 달</option>{months.map((x) => <option key={x} value={x}>{x.slice(0, 4)}년 {Number(x.slice(5))}월</option>)}</select>
          <input name="q" type="search" defaultValue={q} aria-label="끝낸 일 찾기" placeholder="내용" className={`${input} !w-28 sm:!w-40`} /><button className={secondaryButton}>찾기</button></form>}>
          {shown.length ? <ul className="divide-y divide-stone-100">{shown.map((d) => <li key={d.ref} className="flex min-h-11 items-center gap-3 px-4 text-sm"><Link href={d.href} className="min-w-0 flex-1 truncate hover:underline">{d.title}</Link>
            <span className="hidden shrink-0 text-xs text-stone-500 sm:inline">{formatDay(d.day)} 것</span><span className="shrink-0 text-xs tabular-nums text-stone-700">{formatDay(d.done_on)} 완료</span></li>)}</ul> : <Empty>{done.length ? '찾는 것이 없습니다.' : '아직 끝낸 것이 없습니다.'}</Empty>}
        </Panel>
      )}
      {view === 'repeat' && (
        <Panel title="되풀이되는 할 일" note="그만하기를 눌러도 끝낸 기록은 남습니다">
          {alive.length ? <ul className="divide-y divide-stone-100">{alive.map((r) => <li key={r.id} className="flex min-h-14 flex-wrap items-center justify-between gap-3 px-4 py-2 text-sm"><span className="min-w-0"><strong className="block font-medium">{r.title}</strong><span className="text-stone-600">{everyText(r.every, r.start_on)} · {formatDay(r.start_on)}부터</span></span>
            <ConfirmButton action={stopRepeat} id={r.id} label="그만하기" tone="secondary" question={`'${r.title}'을(를) 더 이상 띄우지 않을까요?`} /></li>)}</ul> : <Empty>되풀이되는 일이 없습니다. 할 일을 넣을 때 반복을 고르면 여기에 나옵니다.</Empty>}
        </Panel>
      )}
      {view === 'open' && board.now.concat(board.overdue, board.soon, board.later).some((i) => i.simple && i.task) && (
        <details className="mt-4 text-sm"><summary className="min-h-10 cursor-pointer py-2 text-stone-600">잘못 넣은 것 지우기</summary>
          <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white">{board.now.concat(board.overdue, board.soon, board.later).filter((i) => i.simple && i.task).map((i) => <li key={i.ref} className="flex items-center justify-between gap-3 px-4 py-2"><span className="truncate">{i.title}</span><ConfirmButton action={deleteSimple} id={i.ref} label="삭제" question={`'${i.title}'을(를) 삭제할까요?`} /></li>)}</ul></details>
      )}
    </div>
  );
}
export default function SimplePage(props: { searchParams: Params }) { return <Loading><Simple {...props} /></Loading>; }
