'use client';

import { useActionState } from 'react';
import { changePassword } from './actions';

const input = 'w-full rounded-xl border border-stone-300 px-3 py-2.5 text-sm';

export function PasswordForm({ rule }: { rule: string }) {
  const [message, action, pending] = useActionState(changePassword, null);
  return (
    <form action={action} className="space-y-3">
      <label className="block space-y-1.5 text-sm font-medium text-stone-700"><span>지금 비밀번호</span><input name="current" type="password" required autoComplete="current-password" className={input} /></label>
      <label className="block space-y-1.5 text-sm font-medium text-stone-700"><span>새 비밀번호</span><input name="next" type="password" required minLength={12} autoComplete="new-password" aria-describedby="rule" className={input} /></label>
      <p id="rule" className="text-sm text-stone-500">{rule}</p>
      <label className="block space-y-1.5 text-sm font-medium text-stone-700"><span>새 비밀번호 한 번 더</span><input name="again" type="password" required autoComplete="new-password" className={input} /></label>
      {message && <p role="alert" className="text-sm text-red-700">{message}</p>}
      <button type="submit" disabled={pending} className="w-full rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60">{pending ? '바꾸는 중…' : '비밀번호 바꾸기'}</button>
    </form>
  );
}
