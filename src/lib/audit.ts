import { BANK_FIELDS, COMPANY_FIELDS, SITE_FIELDS } from '@/lib/company';
import { BASIC_FIELDS, PAY_FIELDS, PAYROLL_FIELDS, PRIVATE_FIELDS } from '@/lib/employees';
import { isRole, ROLE_LABEL } from '@/lib/roles';

export type Row = Record<string, unknown>;

export const TABLE_LABEL: Record<string, string> = {
  profiles: '사용자',
  allowed_emails: '초대',
  sensitive_grants: '민감 영역 권한',
  company_profiles: '법인정보',
  brand_assets: '로고·브랜드',
  bank_accounts: '계좌',
  sites: '사업장',
  files: '파일',
  documents: '문서',
  employees: '직원',
  employee_private: '직원 개인정보',
  employee_payroll: '직원 계좌·퇴직금',
  employee_pay: '직원 급여',
  document_templates: '양식',
};
export const ACTION_LABEL: Record<string, string> = {
  insert: '등록', update: '수정', delete: '삭제', issue: '발행', print: '인쇄',
};
const FIELD_LABEL: Record<string, string> = {
  ...Object.fromEntries([...COMPANY_FIELDS, ...BANK_FIELDS, ...SITE_FIELDS, ...BASIC_FIELDS, ...PRIVATE_FIELDS, ...PAYROLL_FIELDS, ...PAY_FIELDS].map((f) => [f.key, f.label])),
  name: '이름', role: '역할', display_name: '이름', deleted_at: '사용 중지·취소', area: '영역',
  effective_from: '시행일', ended_on: '사용 종료일', primary_color: '대표 색', storage_path: '파일', mime: '형식',
  title: '제목', issued_on: '발행일', doc_no: '문서번호', void_reason: '폐기 사유', input: '문서 내용', size: '크기',
};
const HIDDEN = new Set(['id', 'user_id', 'created_at', 'created_by', 'updated_at', 'site_id', 'sort',
  'logo_file_id', 'seal_file_id', 'storage_bucket', 'sha256', 'snapshot', 'template_version_id',
  'revision_of_id', 'revision_no', 'pdf_file_id', 'issued_at', 'issued_by', 'employee_id']);

const DOC_STATUS: Record<string, string> = { draft: '작성 중', issued: '발행', superseded: '개정됨', void: '폐기' };

function show(key: string, value: unknown) {
  if (key === 'deleted_at') return value ? '예' : '아니요';
  if (key === 'input') return value ? '있음' : '없음';
  if (key === 'status') return DOC_STATUS[String(value)] ?? String(value);
  if (key === 'role' && isRole(value)) return ROLE_LABEL[value];
  return value === null || value === undefined || value === '' ? '없음' : String(value);
}

/** 무엇에 대한 기록인지 알아볼 수 있는 이름. */
export function targetName(table: string, row: Row | null): string {
  const key = { profiles: 'email', allowed_emails: 'email', sites: 'name', bank_accounts: 'purpose', company_profiles: 'legal_name', documents: 'title', employees: 'name' }[table];
  return key ? String(row?.[key] ?? '') : '';
}

/** 변경 전후를 사람이 읽을 수 있는 줄로 바꾼다. */
export function describeChange(before: Row | null, after: Row | null): string[] {
  return Object.keys({ ...before, ...after })
    .filter((key) => !HIDDEN.has(key) && JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]))
    .filter((key) => before || (after?.[key] !== null && after?.[key] !== ''))
    .map((key) => {
      const label = FIELD_LABEL[key] ?? key;
      if (key === 'input') return '문서 내용이 바뀜';
      if (before && after) return `${label}: ${show(key, before[key])} → ${show(key, after[key])}`;
      return `${label}: ${show(key, (after ?? before)?.[key])}`;
    });
}
