import { Suspense } from 'react';
import { listBox, ListLink } from '@/components/ui/split-view';
import { card } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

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
      <div className="grid gap-4 sm:grid-cols-2">
        {['오늘 할 일', '기한 임박'].map((title) => (
          <section key={title} className={card}>
            <h2 className="font-semibold">{title}</h2>
            <p className="mt-2 text-sm text-stone-500">준비중입니다.</p>
          </section>
        ))}
      </div>
      <section>
        <h2 className="mb-3 font-semibold">최근 발행 문서</h2>
        <Suspense fallback={<p className="text-sm text-stone-500">불러오는 중…</p>}><RecentDocuments /></Suspense>
      </section>
    </div>
  );
}
