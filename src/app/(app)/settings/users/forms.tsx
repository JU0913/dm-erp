'use client';

import { useActionState } from 'react';
import { ROLE_LABEL, ROLES, type Role } from '@/lib/roles';
import { cancelInvite, inviteUser, issuePassword, updateUser, type ActionState } from './actions';

const field = 'min-h-11 w-full min-w-0 rounded-xl border border-stone-300 bg-white px-3 text-sm';

function Message({ state }: { state: ActionState }) {
  return (
    <p role="status" className={`text-sm empty:hidden ${state?.ok ? 'text-green-700' : 'text-red-700'}`}>{state?.message}</p>
  );
}

const roleOptions = ROLES.map((role) => <option key={role} value={role}>{ROLE_LABEL[role]}</option>);

export function InviteForm() {
  const [state, action, pending] = useActionState(inviteUser, null);
  return (
    <form action={action} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr_1fr_auto] sm:items-end">
        <label className="space-y-1.5 text-sm font-medium"><span>이메일</span>
          <input name="email" type="email" required className={field} />
        </label>
        <label className="space-y-1.5 text-sm font-medium"><span>이름</span>
          <input name="name" maxLength={50} className={field} />
        </label>
        <label className="space-y-1.5 text-sm font-medium"><span>역할</span>
          <select name="role" defaultValue="staff" className={field}>{roleOptions}</select>
        </label>
        <button disabled={pending} className="min-h-11 rounded-xl bg-orange-600 px-5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60">초대</button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function UserForm({ id, label, role, active }: { id: string; label: string; role: Role; active: boolean }) {
  const [state, action, pending] = useActionState(updateUser, null);
  return (
    <form action={action} className="space-y-2" key={`${role}-${active}`}>
      <input type="hidden" name="id" value={id} />
      <div className="flex gap-2">
        <select name="role" defaultValue={role} aria-label={`${label} 역할`} className={field}>{roleOptions}</select>
        <select name="active" defaultValue={active ? 'on' : 'off'} aria-label={`${label} 상태`} className={field}>
          <option value="on">사용</option>
          <option value="off">사용 중지</option>
        </select>
        <button disabled={pending} aria-label={`${label} 저장`} className="min-h-11 shrink-0 rounded-xl border border-stone-300 px-4 text-sm font-medium hover:bg-stone-50 disabled:opacity-60">저장</button>
      </div>
      <Message state={state} />
    </form>
  );
}

export function CancelInviteForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState(cancelInvite, null);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm(`${email} 초대를 취소할까요?`)) e.preventDefault(); }}>
      <input type="hidden" name="email" value={email} />
      <button disabled={pending} aria-label={`${email} 초대 취소`} className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm font-medium hover:bg-stone-50 disabled:opacity-60">초대 취소</button>
      <Message state={state} />
    </form>
  );
}

/** 이미 가입한 사람과 초대만 한 사람 모두 여기서 임시 비밀번호를 받는다(NAS). */
export function PasswordIssueForm({ people }: { people: { email: string; name: string }[] }) {
  const [state, action, pending] = useActionState(issuePassword, null);
  return (
    <form action={action} onSubmit={(e) => { if (!confirm('임시 비밀번호를 만들까요? 전에 쓰던 비밀번호는 더 이상 쓸 수 없습니다.')) e.preventDefault(); }} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select name="email" required defaultValue="" aria-label="비밀번호를 받을 사람" className={`${field} max-w-md flex-1`}>
          <option value="" disabled>사람을 고르세요</option>
          {people.map((p) => <option key={p.email} value={p.email}>{p.name ? `${p.name} (${p.email})` : p.email}</option>)}
        </select>
        <button disabled={pending} className="min-h-11 rounded-xl border border-stone-300 px-4 text-sm font-medium hover:bg-stone-50 disabled:opacity-60">임시 비밀번호 만들기</button>
      </div>
      <Message state={state} />
    </form>
  );
}
