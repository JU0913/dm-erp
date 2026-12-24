'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { loginFailed, loginLocked, loginPassed } from '@/lib/password';
import { PASSWORD_LOGIN } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

export type LoginState = { message: string | null; sent: boolean };

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  if (!email) return { message: '이메일을 입력해 주세요.', sent: false };

  const origin = (await headers()).get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${origin}/auth/callback`, shouldCreateUser: true },
  });
  if (error?.status === 429) {
    return { message: '요청이 너무 잦습니다. 잠시 뒤 다시 시도해 주세요.', sent: false };
  }
  if (error) {
    // 초대되지 않은 이메일은 트리거가 가입을 막는다. 존재 여부를 알리지 않도록 같은 안내를 준다.
    return { message: '로그인 링크를 보내지 못했습니다. 초대된 이메일인지 확인해 주세요.', sent: false };
  }
  return { message: null, sent: true };
}

/** 비밀번호 로그인(NAS). 계정이 있는지 알 수 없도록 실패 안내는 하나로 쓴다. */
export async function signInWithPassword(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get('email') ?? '').trim().toLowerCase();
  const password = String(formData.get('password') ?? '');
  if (!PASSWORD_LOGIN || !email || !password) return { message: '이메일과 비밀번호를 입력해 주세요.', sent: false };
  if (loginLocked(email)) return { message: '비밀번호를 여러 번 틀려 잠시 막았습니다. 10분 뒤에 다시 시도해 주세요.', sent: false };

  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error && error.code !== 'invalid_credentials') return { message: '지금은 로그인할 수 없습니다. 잠시 뒤 다시 시도해 주세요.', sent: false };
  if (error) {
    loginFailed(email);
    return { message: '이메일이나 비밀번호가 맞지 않습니다.', sent: false };
  }
  loginPassed(email);
  redirect(data.user?.app_metadata.temp_password ? '/password' : '/');
}

export async function signInWithGoogle() {
  const origin = (await headers()).get('origin') ?? process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: `${origin}/auth/callback` },
  });
  if (error || !data.url) redirect('/login?error=google');
  redirect(data.url);
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect('/login');
}
