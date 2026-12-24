'use client';

import { useSearchParams } from 'next/navigation';
import { Suspense, useActionState } from 'react';
import { PASSWORD_LOGIN } from '@/lib/supabase/env';
import { sendMagicLink, signInWithGoogle, signInWithPassword, type LoginState } from './actions';

// Google Cloud에서 OAuth를 설정한 뒤 켠다. 그전에는 눌러도 오류만 나므로 숨긴다.
const GOOGLE_ENABLED = process.env.NEXT_PUBLIC_GOOGLE_LOGIN === 'on';

const initial: LoginState = { message: null, sent: false };

const ERRORS: Record<string, string> = {
  auth: '로그인 링크가 만료되었거나 이미 사용되었습니다. 링크를 요청한 브라우저에서 새 링크를 받아 주세요.',
  disabled: '사용이 중지된 계정입니다. 관리자에게 문의해 주세요.',
  google: 'Google 로그인을 시작하지 못했습니다. 이메일로 로그인해 주세요.',
};

function LoginError() {
  const message = ERRORS[useSearchParams().get('error') ?? ''];
  return message ? <p role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">{message}</p> : null;
}

export default function LoginPage() {
  const [state, action, pending] = useActionState(PASSWORD_LOGIN ? signInWithPassword : sendMagicLink, initial);

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#FAFAF9] p-4">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-stone-200 bg-white p-8">
        <div className="text-center">
          <h1 className="text-xl font-bold text-orange-700">디엠 ERP</h1>
          <p className="mt-1 text-sm text-stone-500">초대된 계정으로만 로그인할 수 있습니다.</p>
        </div>

        <Suspense fallback={null}><LoginError /></Suspense>

        {GOOGLE_ENABLED && (
          <>
            <form action={signInWithGoogle}>
              <button type="submit" className="w-full rounded-xl border border-stone-300 px-4 py-2.5 text-sm font-medium hover:bg-stone-50">
                Google 계정으로 로그인
              </button>
            </form>

            <div className="flex items-center gap-3 text-xs text-stone-400">
              <span className="h-px flex-1 bg-stone-200" />
              또는
              <span className="h-px flex-1 bg-stone-200" />
            </div>
          </>
        )}

        {state.sent ? (
          <p className="rounded-xl bg-orange-50 p-4 text-sm text-stone-700">
            입력하신 이메일로 로그인 링크를 보냈습니다. 메일의 링크를 눌러 주세요.
          </p>
        ) : (
          <form action={action} className="space-y-3">
            <label className="block text-sm font-medium text-stone-700" htmlFor="email">
              {PASSWORD_LOGIN ? '이메일' : '이메일로 로그인 링크 받기'}
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm "
            />
            {PASSWORD_LOGIN && (
              <>
                <label className="block text-sm font-medium text-stone-700" htmlFor="password">비밀번호</label>
                <input id="password" name="password" type="password" required autoComplete="current-password" className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm" />
              </>
            )}
            {state.message && <p role="alert" className="text-sm text-red-700">{state.message}</p>}
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60"
            >
              {PASSWORD_LOGIN ? (pending ? '확인하는 중…' : '로그인') : pending ? '보내는 중…' : '로그인 링크 보내기'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
