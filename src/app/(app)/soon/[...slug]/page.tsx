import Link from 'next/link';
import { notFound } from 'next/navigation';
import { menuGroups, topMenu, bottomMenu } from '@/config/menu';

export default async function SoonPage({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  const href = `/soon/${slug.join('/')}`;
  const item = [...topMenu, ...bottomMenu, ...menuGroups.flatMap((g) => g.items)].find((m) => m.href === href);
  if (!item) notFound();

  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center">
      <span className="rounded-full bg-stone-200 px-3 py-1 text-xs text-stone-600">준비중</span>
      <h1 className="mt-4 text-2xl font-bold">{item.label}</h1>
      <p className="mt-2 text-sm text-stone-500">이 메뉴는 아직 구현되지 않았습니다.</p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-orange-600 hover:underline">
        홈으로 돌아가기
      </Link>
    </section>
  );
}
