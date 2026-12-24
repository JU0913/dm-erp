import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { ConfirmButton } from '@/components/ui/save-form';
import { requireUser } from '@/lib/auth';
import { GRANT_AREAS, ROLE_LABEL, type Role } from '@/lib/roles';
import { PASSWORD_LOGIN } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { toggleGrant } from './actions';
import { CancelInviteForm, InviteForm, PasswordIssueForm, UserForm } from './forms';

export const metadata: Metadata = { title: '사용자·권한 | 디엠 ERP' };

const card = 'rounded-2xl border border-stone-200 bg-white p-5';

async function Users() {
  const me = await requireUser();
  if (me.role !== 'admin') return <NoAccess />;

  const supabase = await createClient();
  const [profiles, invites, grants] = await Promise.all([
    supabase.from('profiles').select('id, email, display_name, role, deleted_at').order('created_at'),
    supabase.from('allowed_emails').select('email, display_name, role').is('deleted_at', null).order('created_at'),
    supabase.from('sensitive_grants').select('user_id, area').is('deleted_at', null),
  ]);
  if (profiles.error || invites.error || grants.error) throw new Error('사용자 목록을 읽지 못했습니다.');
  const joined = new Set(profiles.data.map((p) => p.email));
  const waiting = invites.data.filter((i) => !joined.has(i.email));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-bold">사용자·권한</h1>

      <section className={card}>
        <h2 className="mb-4 font-semibold">사용자 초대</h2>
        <InviteForm />
        <p className="mt-3 text-sm text-stone-500">초대 메일은 보내지 않습니다. 로그인 주소를 직접 알려 주세요.</p>
      </section>

      {PASSWORD_LOGIN && (
        <section className={card}>
          <h2 className="font-semibold">임시 비밀번호</h2>
          <p className="mb-4 mt-1 text-sm text-stone-600">처음 쓰는 사람이나 비밀번호를 잊은 사람에게 만들어 줍니다. 받은 사람은 로그인한 뒤 본인 비밀번호로 바꿔야 다른 화면을 볼 수 있습니다.</p>
          <PasswordIssueForm people={[...profiles.data.filter((p) => !p.deleted_at && p.id !== me.id), ...waiting].map((p) => ({ email: p.email, name: p.display_name }))} />
        </section>
      )}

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

      {GRANT_AREAS.map(({ area, title, short, what }) => (
      <section key={area} id={area} aria-label={title} className={card}>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-stone-600">관리자도 여기서 지정해야 볼 수 있습니다. {area === 'payroll' && '부서담당과 직원은 직원 명단 자체가 보이지 않아 '}관리자만 지정할 수 있습니다.</p>
        <ul className="mt-2 divide-y divide-stone-100">
          {profiles.data.filter((p) => p.role === 'admin' && !p.deleted_at).map((p) => {
            const name = p.display_name || p.email;
            const granted = grants.data.some((g) => g.user_id === p.id && g.area === area);
            return (
              <li key={p.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <p className="text-sm"><span className="font-medium">{name}</span> · {granted ? '볼 수 있음' : '볼 수 없음'}</p>
                <ConfirmButton tone="secondary" action={toggleGrant.bind(null, area)} id={p.id} label={granted ? '권한 거두기' : '볼 수 있게 하기'}
                  question={granted ? `${name} 님의 ${short} 권한을 거둘까요?` : `${name} 님이 ${what} 볼 수 있게 할까요?`} />
              </li>
            );
          })}
        </ul>
      </section>
      ))}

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
