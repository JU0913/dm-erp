import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { allMenuItems } from '@/config/menu';

type Props = { params: Promise<{ slug: string[] }> };

async function Soon({ params }: Props) {
  const { slug } = await params;
  const item = allMenuItems.find((m) => m.status === 'soon' && m.href === `/soon/${slug.join('/')}`);
  if (!item) notFound();

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center">
      <span className="rounded-full bg-stone-100 px-3 py-1 text-xs text-stone-600">준비중</span>
      <h1 className="mt-4 text-2xl font-bold">{item.label}</h1>
      <p className="mt-2 text-sm text-stone-600">아직 만들지 않은 메뉴입니다.</p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-orange-700 hover:underline">홈으로 돌아가기</Link>
    </section>
  );
}

export default function SoonPage(props: Props) {
  return <Suspense fallback={null}><Soon {...props} /></Suspense>;
}
