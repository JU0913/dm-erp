import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** 로그인 사용자 세션으로 DB 에 접근한다 (RLS 적용). 서버 코드의 기본 클라이언트. */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            for (const { name, value, options } of list) cookieStore.set(name, value, options);
          } catch {
            // Server Component 에서는 쿠키를 쓸 수 없다. proxy.ts 가 세션을 갱신한다.
          }
        },
      },
    },
  );
}
