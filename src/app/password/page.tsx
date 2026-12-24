import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { requireSignIn } from '@/lib/auth';
import { PASSWORD_RULE } from '@/lib/password';
import { PASSWORD_LOGIN } from '@/lib/supabase/env';
import { PasswordForm } from './form';

export const metadata: Metadata = { title: '비밀번호 바꾸기 | 디엠 ERP' };

async function Password() {
  const { email, temporary } = await requireSignIn();
  return (
    <>
      <p className="text-center text-sm text-stone-500">{email}</p>
      {temporary && <p className="rounded-xl bg-orange-50 p-4 text-sm text-stone-700">받은 임시 비밀번호는 한 번만 씁니다. 본인만 아는 비밀번호로 바꿔 주세요.</p>}
      <PasswordForm rule={PASSWORD_RULE} />
      {!temporary && <Link href="/" className="block text-center text-sm text-stone-600 hover:underline">바꾸지 않고 돌아가기</Link>}
    </>
  );
}

export default function PasswordPage() {
  if (!PASSWORD_LOGIN) notFound();
  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FAFAF9] p-4">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-stone-200 bg-white p-8">
        <h1 className="text-center text-xl font-bold">비밀번호 바꾸기</h1>
        <Suspense fallback={<p className="text-sm text-stone-500">불러오는 중…</p>}><Password /></Suspense>
      </div>
    </main>
  );
}
