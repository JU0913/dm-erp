'use server';

import { revalidatePath } from 'next/cache';
import { requireUser } from '@/lib/auth';
import { temporaryPassword } from '@/lib/password';
import { GRANT_AREAS, isRole, type GrantArea } from '@/lib/roles';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';

export type ActionState = { ok: boolean; message: string } | null;

const fail = (message: string): ActionState => ({ ok: false, message });

const DB_ERRORS: [string, string][] = [
  ['cannot_demote_self', '자기 자신의 관리자 권한은 바꿀 수 없습니다.'],
  ['last_admin', '관리자가 한 명도 남지 않아 바꿀 수 없습니다.'],
];

function explain(message: string) {
  return DB_ERRORS.find(([key]) => message.includes(key))?.[1] ?? '저장하지 못했습니다. 다시 시도해 주세요.';
}

export async function inviteUser(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail('권한이 없습니다.');

  const email = String(form.get('email') ?? '').trim().toLowerCase();
  const display_name = String(form.get('name') ?? '').trim();
  const role = form.get('role');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return fail('이메일 형식을 확인해 주세요.');
  if (display_name.length > 50) return fail('이름은 50자까지 쓸 수 있습니다.');
  if (!isRole(role)) return fail('역할을 선택해 주세요.');

  const supabase = await createClient();
  const { data: existing } = await supabase.from('allowed_emails').select('deleted_at').eq('email', email).maybeSingle();
  if (existing && !existing.deleted_at) return fail('이미 초대한 이메일입니다.');

  // 취소했던 초대는 같은 행을 되살린다.
  const { error } = existing
    ? await supabase.from('allowed_emails').update({ role, display_name, deleted_at: null }).eq('email', email)
    : await supabase.from('allowed_emails').insert({ email, role, display_name });
  if (error) return fail(explain(error.message));

  revalidatePath('/settings/users');
  return { ok: true, message: `${email} 님을 초대했습니다. 이제 이 이메일로 로그인할 수 있습니다.` };
}

export async function cancelInvite(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail('권한이 없습니다.');
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('allowed_emails').update({ deleted_at: new Date().toISOString() })
    .eq('email', String(form.get('email'))).select('email');
  if (error || !data?.length) return fail(explain(error?.message ?? ''));
  revalidatePath('/settings/users');
  return { ok: true, message: '초대를 취소했습니다.' };
}

/** 임시 비밀번호를 만들어 한 번 보여준다(NAS). 받은 사람은 로그인하자마자 본인 것으로 바꿔야 한다. */
export async function issuePassword(_prev: ActionState, form: FormData): Promise<ActionState> {
  const me = await requireUser();
  const admin = createAdminClient();
  if (me.role !== 'admin' || !admin) return fail('권한이 없습니다.');
  const email = String(form.get('email') ?? '').trim().toLowerCase();
  if (email === me.email) return fail('본인 비밀번호는 오른쪽 위 내 계정의 "비밀번호 바꾸기"에서 바꿔 주세요.');

  const supabase = await createClient();
  const [{ data: profile, error }, { data: invite, error: inviteError }] = await Promise.all([
    supabase.from('profiles').select('id, deleted_at').eq('email', email).maybeSingle(),
    supabase.from('allowed_emails').select('email').eq('email', email).is('deleted_at', null).maybeSingle(),
  ]);
  if (error || inviteError) return fail(explain(''));
  if (profile ? profile.deleted_at : !invite) return fail('초대했거나 사용 중인 계정에만 만들 수 있습니다.');

  const password = temporaryPassword();
  const account = { password, app_metadata: { temp_password: true } };
  const { error: saveError } = profile
    ? await admin.auth.admin.updateUserById(profile.id, account)
    : await admin.auth.admin.createUser({ email, email_confirm: true, ...account });
  if (saveError) return fail(explain(''));
  revalidatePath('/settings/users');
  return { ok: true, message: `${email} 임시 비밀번호: ${password} (지금 한 번만 보입니다. 본인에게 직접 알려 주세요)` };
}

/** 민감 영역 열람 권한을 주거나 거둔다. 변경 기록에 남는다. */
export async function toggleGrant(area: GrantArea, _prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail('권한이 없습니다.');
  if (!GRANT_AREAS.some((a) => a.area === area)) return fail('권한이 없습니다.');
  const user_id = String(form.get('id'));
  const supabase = await createClient();
  const { data: revoked, error } = await supabase.from('sensitive_grants').update({ deleted_at: new Date().toISOString() })
    .eq('user_id', user_id).eq('area', area).is('deleted_at', null).select('id');
  if (error) return fail(explain(error.message));
  if (!revoked.length) {
    const { error: grantError } = await supabase.from('sensitive_grants').insert({ user_id, area });
    if (grantError) return fail(explain(grantError.message));
  }
  revalidatePath('/', 'layout');
  return { ok: true, message: '저장했습니다.' };
}

export async function updateUser(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail('권한이 없습니다.');
  const role = form.get('role');
  const active = form.get('active');
  if (!isRole(role) || (active !== 'on' && active !== 'off')) return fail('입력값을 확인해 주세요.');

  const supabase = await createClient();
  const { data, error } = await supabase
    .from('profiles').update({ role, deleted_at: active === 'on' ? null : new Date().toISOString() })
    .eq('id', String(form.get('id'))).select('id');
  if (error || !data?.length) return fail(explain(error?.message ?? ''));
  revalidatePath('/settings/users');
  return { ok: true, message: '저장했습니다.' };
}
