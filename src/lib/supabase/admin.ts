import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { supabaseUrl } from '@/lib/supabase/env';

/** 계정의 비밀번호를 정할 때만 쓰는 관리자 연결(NAS). 부르기 전에 반드시 권한을 확인한다. 키가 없으면 null. */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_KEY;
  return key ? createClient(supabaseUrl(), key, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
}
