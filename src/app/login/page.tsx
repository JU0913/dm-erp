'use client';

import { useActionState } from 'react';
import { sendMagicLink, signInWithGoogle, type LoginState } from './actions';

const initial: LoginState = { message: null, sent: false };

export default function LoginPage() {
  const [state, action, pending] = useActionState(sendMagicLink, initial);

  return (
    <main className="flex min-h-screen items-center justify-center bg-[#FAFAF9] p-4">
      <div className="w-full max-w-sm space-y-6 rounded-2xl border border-stone-200 bg-white p-8">
        <div className="text-center">
          <h1 className="text-xl font-bold text-orange-600">디엠 ERP</h1>
          <p className="mt-1 text-sm text-stone-500">초대된 계정으로만 로그인할 수 있습니다.</p>
        </div>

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

        {state.sent ? (
          <p className="rounded-xl bg-orange-50 p-4 text-sm text-stone-700">
            입력하신 이메일로 로그인 링크를 보냈습니다. 메일의 링크를 눌러 주세요.
          </p>
        ) : (
          <form action={action} className="space-y-3">
            <label className="block text-sm font-medium text-stone-700" htmlFor="email">
              이메일로 로그인 링크 받기
            </label>
            <input
              id="email"
              name="email"
              type="email"
              required
              autoComplete="email"
              className="w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm outline-none focus:border-orange-500"
            />
            {state.message && <p className="text-sm text-red-600">{state.message}</p>}
            <button
              type="submit"
              disabled={pending}
              className="w-full rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-600 disabled:opacity-60"
            >
              {pending ? '보내는 중…' : '로그인 링크 보내기'}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
