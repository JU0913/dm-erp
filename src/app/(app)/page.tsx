import Link from 'next/link';
import { Suspense } from 'react';
import { listBox, ListLink } from '@/components/ui/split-view';
import { card } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { readBoard } from '@/lib/task-data';
import { urgency, whenText } from '@/lib/tasks';

const TOP = 5;

async function UrgentTasks() {
  if ((await requireUser()).role !== 'admin') return null;
  const today = todayInSeoul();
  const { overdue, now } = await readBoard(await createClient(), today);
  const items = [...overdue, ...now];
  return (
    <section>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-semibold">지금 할 일 {items.length}건</h2>
        <Link href="/tasks" className="inline-flex min-h-11 items-center text-sm font-medium text-orange-700 hover:underline">모두 보기</Link>
      </div>
      {items.length === 0 ? <p className={`${card} text-sm text-stone-600`}>지금 할 일이 없습니다.</p> : (
        <ul className={listBox}>
          {items.slice(0, TOP).map((item) => (
            <ListLink key={item.ref} href={`/tasks?id=${encodeURIComponent(item.ref)}`} selected={false} title={item.title} note={item.notice?.target} sub={whenText(item)} badge={[item.task?.kind === 'event' ? '일정' : `위험 ${item.risk}`, urgency(item, today)]} />
          ))}
        </ul>
      )}
    </section>
  );
}

async function RecentDocuments() {
  await requireUser();
  const supabase = await createClient();
  const { data } = await supabase.from('documents').select('id, title, doc_no, issued_on')
    .eq('status', 'issued').order('issued_at', { ascending: false }).limit(5);
  if (!data?.length) return <p className={`${card} text-sm text-stone-600`}>발행한 문서가 없습니다.</p>;
  return (
    <ul className={listBox}>
      {data.map((d) => <ListLink key={d.id} href={`/documents?id=${d.id}`} selected={false} title={d.title} sub={`${d.doc_no} · ${d.issued_on}`} />)}
    </ul>
  );
}

export default function HomePage() {
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">홈</h1>
      <Suspense fallback={<p className="text-sm text-stone-500">불러오는 중…</p>}><UrgentTasks /></Suspense>
      <section>
        <h2 className="mb-3 font-semibold">최근 발행 문서</h2>
        <Suspense fallback={<p className="text-sm text-stone-500">불러오는 중…</p>}><RecentDocuments /></Suspense>
      </section>
    </div>
  );
}
