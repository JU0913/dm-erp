'use server';

import { createClient as createPlainClient } from '@supabase/supabase-js';
import { redirect } from 'next/navigation';
import { requireSignIn } from '@/lib/auth';
import { loginFailed, loginLocked, passwordProblem } from '@/lib/password';
import { createAdminClient } from '@/lib/supabase/admin';
import { supabaseKey, supabaseUrl } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

export async function changePassword(_prev: string | null, form: FormData): Promise<string | null> {
  const user = await requireSignIn();
  const admin = createAdminClient();
  if (!admin) return '이 ERP에서는 비밀번호를 쓰지 않습니다.';
  const current = String(form.get('current') ?? '');
  const next = String(form.get('next') ?? '');
  if (next !== String(form.get('again') ?? '')) return '새 비밀번호 두 칸이 서로 다릅니다.';
  if (next === current) return '지금 비밀번호와 다른 것으로 정해 주세요.';
  const problem = passwordProblem(next, user.email);
  if (problem) return problem;

  if (loginLocked(user.email)) return '비밀번호를 여러 번 틀려 잠시 막았습니다. 10분 뒤에 다시 시도해 주세요.';
  const check = createPlainClient(supabaseUrl(), supabaseKey(), { auth: { persistSession: false } });
  if ((await check.auth.signInWithPassword({ email: user.email, password: current })).error) {
    loginFailed(user.email);
    return '지금 비밀번호가 맞지 않습니다.';
  }
  const { error } = await admin.auth.admin.updateUserById(user.id, { password: next, app_metadata: { temp_password: false } });
  if (error) return '비밀번호를 바꾸지 못했습니다. 다시 시도해 주세요.';

  // 새 비밀번호로 다시 로그인하고, 다른 기기에서 열려 있던 것은 모두 로그아웃한다.
  const supabase = await createClient();
  const { error: failed } = await supabase.auth.signInWithPassword({ email: user.email, password: next });
  if (failed) redirect('/login');
  await supabase.auth.signOut({ scope: 'others' });
  redirect('/');
}
