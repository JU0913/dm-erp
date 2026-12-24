import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { PASSWORD_LOGIN, supabaseKey, supabaseUrl } from '@/lib/supabase/env';

const PUBLIC_PATHS = ['/login', '/auth/callback'];

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    supabaseUrl(),
    supabaseKey(),
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
          Object.entries(headers).forEach(([key, value]) => response.headers.set(key, value));
        },
      },
    },
  );

  // 세션 갱신을 위해 반드시 getClaims/getUser를 호출한다.
  const { data } = await supabase.auth.getClaims();
  const isPublic = PUBLIC_PATHS.includes(request.nextUrl.pathname);

  if (!data?.claims && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  // 받은 임시 비밀번호는 본인 것으로 바꿀 때까지 다른 화면과 자료를 열 수 없다(NAS).
  if (PASSWORD_LOGIN && data?.claims.app_metadata?.temp_password && !isPublic && request.nextUrl.pathname !== '/password') {
    const url = request.nextUrl.clone();
    url.pathname = '/password';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|woff2)$).*)'],
};
