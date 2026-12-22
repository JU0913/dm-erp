import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { requireUser } from '@/lib/auth';
import { ROLE_LABEL, type Role } from '@/lib/roles';
import { createClient } from '@/lib/supabase/server';
import { CancelInviteForm, InviteForm, UserForm } from './forms';

export const metadata: Metadata = { title: '사용자·권한 | 디엠 ERP' };

const card = 'rounded-2xl border border-stone-200 bg-white p-5';

async function Users() {
  const me = await requireUser();
  if (me.role !== 'admin') return <NoAccess />;

  const supabase = await createClient();
  const [profiles, invites] = await Promise.all([
    supabase.from('profiles').select('id, email, display_name, role, deleted_at').order('created_at'),
    supabase.from('allowed_emails').select('email, display_name, role').is('deleted_at', null).order('created_at'),
  ]);
  if (profiles.error || invites.error) throw new Error('사용자 목록을 읽지 못했습니다.');
  const joined = new Set(profiles.data.map((p) => p.email));
  const waiting = invites.data.filter((i) => !joined.has(i.email));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <h1 className="text-2xl font-bold">사용자·권한</h1>

      <section className={card}>
        <h2 className="mb-4 font-semibold">사용자 초대</h2>
        <InviteForm />
        <p className="mt-3 text-sm text-stone-500">초대 메일은 보내지 않습니다. 로그인 주소를 직접 알려 주세요.</p>
      </section>

      <section className={card}>
        <h2 className="font-semibold">사용자 {profiles.data.length}명</h2>
        <ul className="mt-2 divide-y divide-stone-100">
          {profiles.data.map((p) => (
            <li key={p.id} className="grid gap-3 py-4 md:grid-cols-2 md:items-center">
              <div>
                <p className="font-medium">{p.display_name || p.email}</p>
                {p.display_name && <p className="text-sm text-stone-500">{p.email}</p>}
              </div>
              {p.id === me.id
                ? <p className="text-sm text-stone-600">{ROLE_LABEL[p.role as Role]} · 본인 권한은 바꿀 수 없습니다</p>
                : <UserForm id={p.id} label={p.email} role={p.role as Role} active={!p.deleted_at} />}
            </li>
          ))}
        </ul>
      </section>

      <section className={card}>
        <h2 className="font-semibold">아직 로그인하지 않은 초대 {waiting.length}명</h2>
        {waiting.length === 0 && <p className="mt-2 text-sm text-stone-500">기다리는 초대가 없습니다.</p>}
        <ul className="divide-y divide-stone-100">
          {waiting.map((i) => (
            <li key={i.email} className="flex flex-wrap items-center justify-between gap-3 py-4">
              <div>
                <p className="font-medium">{i.display_name || i.email}</p>
                <p className="text-sm text-stone-500">{i.display_name && `${i.email} · `}{ROLE_LABEL[i.role as Role]}</p>
              </div>
              <CancelInviteForm email={i.email} />
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

export default function UsersPage() {
  return <Suspense fallback={<p className="text-sm text-stone-500">불러오는 중…</p>}><Users /></Suspense>;
}
