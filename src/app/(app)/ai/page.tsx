import type { Metadata } from 'next';
import Link from 'next/link';
import { Loading } from '@/components/ui/split-view';
import { card, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';

export const metadata: Metadata = { title: 'AI 비서 | 디엠 ERP' };

async function Ai() {
  await requireUser();
  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-4 text-xl font-bold">AI 비서 <span className="ml-1 rounded-full bg-stone-200 px-2.5 py-1 align-middle text-xs font-medium text-stone-700">준비중</span></h1>
      <div className={`${card} space-y-3 text-sm`}>
        <p>아직 연결하지 않았습니다. 연결하면 기록을 바탕으로 보고서 초안을 쓰고, 밀린 일을 정리해 줍니다.</p>
        <p className="text-stone-600">회사 자료를 외부 AI로 보내는 일이라 어떤 자료까지 보낼지, 비용을 얼마까지 쓸지 정한 뒤에 켭니다.</p>
        <Link href="/tasks?f=today" className={secondaryButton}>오늘 할 일 보기</Link>
      </div>
    </div>
  );
}
export default function AiPage() { return <Loading><Ai /></Loading>; }
