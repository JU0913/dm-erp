import 'server-only';
import { io } from 'next/cache';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import type { Role } from '@/lib/roles';
import { PASSWORD_LOGIN } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';

export type CurrentUser = { id: string; email: string; name: string; role: Role };
type SignedIn = CurrentUser & { temporary: boolean };

/** 로그인한 사용자와 임시 비밀번호로 들어왔는지. 비밀번호 바꾸기 화면만 직접 부르고, 나머지는 requireUser를 쓴다. */
export const requireSignIn = cache(async (): Promise<SignedIn> => {
  await io(); // 세션 만료 검사가 현재 시각을 읽으므로 미리 렌더링하지 않는다.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect('/login');

  const { data: profile, error } = await supabase
    .from('profiles')
    .select('id, email, display_name, role, deleted_at')
    .eq('id', auth.claims.sub)
    .maybeSingle();
  if (error) throw new Error(`프로필을 읽지 못했습니다: ${error.message}`);
  if (!profile || profile.deleted_at) redirect('/login?error=disabled');

  return {
    id: profile.id,
    email: profile.email,
    name: profile.display_name || profile.email,
    role: profile.role as Role,
    temporary: PASSWORD_LOGIN && Boolean(auth.claims.app_metadata?.temp_password),
  };
});

/**
 * 로그인한 사용자. 로그인하지 않았거나 사용 중지된 계정이면 로그인 화면으로 보낸다.
 * 레이아웃의 검사는 하위 페이지를 보호하지 못하므로, 데이터를 읽는 페이지와 서버 액션마다 호출한다.
 */
export const requireUser = cache(async (): Promise<CurrentUser> => {
  const { temporary, ...user } = await requireSignIn();
  if (temporary) redirect('/password'); // 받은 임시 비밀번호는 본인 것으로 바꿔야 쓸 수 있다(NAS).
  return user;
});
