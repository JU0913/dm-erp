import { collectPaths, TemplateError } from "./render";

/** 회사·사업장 자리표시자 (DB 함수 document_context 의 결과 키와 같아야 한다) */
export const CONTEXT_PATHS: Record<string, string> = {
  "company.legal_name": "법인명(상호)",
  "company.trade_name": "사업소명",
  "company.english_name": "영문명",
  "company.corp_type": "법인 형태",
  "company.biz_no": "사업자등록번호",
  "company.corp_reg_no": "법인등록번호",
  "company.ceo_name": "대표자",
  "company.biz_type": "업태",
  "company.biz_item": "종목",
  "company.capital": "자본금",
  "company.founded_on": "개업일",
  "company.phone": "대표 전화",
  "company.fax": "팩스",
  "company.email": "대표 메일",
  "company.hq_address": "본점 소재지",
  "site.name": "사업장명",
  "site.kind": "사업장 구분",
  "site.address": "사업장 주소",
  "site.address_detail": "사업장 상세주소",
  "site.full_address": "사업장 전체 주소",
  "site.phone": "사업장 전화",
  "brand.logo_url": "로고",
  "brand.seal_url": "직인",
  "brand.primary_color": "브랜드 색",
  "bank.bank_name": "은행",
  "bank.account_no": "계좌번호",
  "bank.holder": "예금주",
  "doc.no": "문서번호",
  "doc.issued_on": "발행일",
  "doc.title": "문서 제목",
};

export function labelForPath(path: string): string {
  return CONTEXT_PATHS[path] ?? path.replace(/^input\./, "");
}

/** 템플릿 저장 전 검사: 모르는 자리표시자, 입력 항목에 없는 input.* 경로 */
export function validateTemplatePaths(body: string, inputKeys: string[]): string[] {
  const errors: string[] = [];
  let paths: string[];
  try {
    paths = collectPaths(body);
  } catch (e) {
    return [e instanceof TemplateError ? e.message : String(e)];
  }
  for (const p of paths) {
    if (p.startsWith("input.")) {
      const key = p.split(".")[1];
      if (!inputKeys.includes(key)) errors.push(`입력 항목에 없는 자리표시자: {{${p}}}`);
    } else if (!(p in CONTEXT_PATHS)) {
      errors.push(`알 수 없는 자리표시자: {{${p}}}`);
    }
  }
  return errors;
}

/** 관리자가 작성한 템플릿 HTML 에서 실행 가능한 요소를 제거한다 (보조 방어. 표시는 sandbox iframe + CSP). */
export function sanitizeTemplateHtml(html: string): string {
  return html
    .replace(/<\s*(script|style|iframe|object|embed|form)\b[\s\S]*?<\s*\/\s*\1\s*>/gi, "")
    .replace(/<\s*\/?\s*(script|style|iframe|object|embed|link|meta|base|form)\b[^>]*>/gi, "")
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(href|src)\s*=\s*(["'])\s*javascript:[^"']*\2/gi, '$1=""');
}
