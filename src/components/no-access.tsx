import Link from 'next/link';

export function NoAccess() {
  return (
    <section className="mx-auto max-w-xl rounded-2xl border border-stone-200 bg-white p-8 text-center">
      <h1 className="text-xl font-bold">접근 권한이 없습니다</h1>
      <p className="mt-2 text-sm text-stone-600">지금 역할로는 볼 수 없는 화면입니다. 필요하면 관리자에게 요청해 주세요.</p>
      <Link href="/" className="mt-6 inline-block text-sm font-medium text-orange-700 hover:underline">홈으로 돌아가기</Link>
    </section>
  );
}
