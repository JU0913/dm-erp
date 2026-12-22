export default function HomePage() {
  return (
    <section className="mx-auto max-w-4xl space-y-6">
      <h1 className="text-2xl font-bold">홈</h1>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold">오늘 할 일</h2>
          <p className="mt-2 text-sm text-stone-500">준비중입니다.</p>
        </div>
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h2 className="font-semibold">기한 임박</h2>
          <p className="mt-2 text-sm text-stone-500">준비중입니다.</p>
        </div>
      </div>
    </section>
  );
}
