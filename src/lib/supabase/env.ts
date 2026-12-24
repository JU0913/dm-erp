/**
 * Supabase 주소와 공개 키. PC에서는 .env.local의 NEXT_PUBLIC_ 값을 쓴다.
 * NAS에서는 같은 이미지를 설치할 때마다 다른 키로 켜야 해서, 실행할 때 읽는 SUPABASE_URL과 SUPABASE_ANON_KEY가 먼저다.
 */
export const supabaseUrl = () => process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const supabaseKey = () => process.env.SUPABASE_ANON_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

/**
 * 브라우저가 직접 여는 서명된 파일 주소. NAS에서는 서버 주소(SUPABASE_URL)가 안쪽 이름이라 브라우저가 찾지 못한다.
 * 그래서 앞부분을 떼고 ERP와 같은 주소로 열게 한다. 접속 창구(nas/Caddyfile)는 서명된 주소만 넘긴다.
 */
export const browserUrl = (url: string) => (process.env.SUPABASE_URL && url.startsWith(process.env.SUPABASE_URL) ? url.slice(process.env.SUPABASE_URL.length) : url);

/** NAS에서는 메일 링크 대신 비밀번호로 로그인한다. 이미지를 만들 때 정해진다. */
export const PASSWORD_LOGIN = process.env.NEXT_PUBLIC_PASSWORD_LOGIN === 'on';
