import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * 서비스 키 클라이언트 (RLS 우회). 시스템 작업 전용:
 *   - 발행 PDF 저장·읽기 (documents 버킷)
 *   - 권한 확인을 마친 뒤의 파일 다운로드
 * 사용자 요청 데이터를 이 클라이언트로 조회하지 않는다.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY 가 설정되지 않았습니다.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
