import Link from 'next/link';

export default function NotFound() {
  return (
    <section className="mx-auto mt-16 max-w-xl p-8 text-center">
      <h1 className="text-xl font-bold">페이지를 찾을 수 없습니다</h1>
      <p className="mt-2 text-sm text-stone-600">주소가 바뀌었거나 없는 화면입니다.</p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-orange-700 hover:underline">홈으로 돌아가기</Link>
    </section>
  );
}
