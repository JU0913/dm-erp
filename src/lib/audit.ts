import { BANK_FIELDS, COMPANY_FIELDS, SITE_FIELDS } from '@/lib/company';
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
};
export const ACTION_LABEL: Record<string, string> = {
  insert: '등록', update: '수정', delete: '삭제', issue: '발행', print: '인쇄',
};
const FIELD_LABEL: Record<string, string> = {
  ...Object.fromEntries([...COMPANY_FIELDS, ...BANK_FIELDS, ...SITE_FIELDS].map((f) => [f.key, f.label])),
  name: '이름', role: '역할', display_name: '이름', deleted_at: '사용 중지·취소', area: '영역',
  effective_from: '시행일', ended_on: '사용 종료일', primary_color: '대표 색', storage_path: '파일', mime: '형식', size: '크기',
};
const HIDDEN = new Set(['id', 'user_id', 'created_at', 'created_by', 'updated_at', 'site_id', 'sort',
  'logo_file_id', 'seal_file_id', 'storage_bucket', 'sha256']);

function show(key: string, value: unknown) {
  if (key === 'deleted_at') return value ? '예' : '아니요';
  if (key === 'role' && isRole(value)) return ROLE_LABEL[value];
  return value === null || value === undefined || value === '' ? '없음' : String(value);
}

/** 무엇에 대한 기록인지 알아볼 수 있는 이름. */
export function targetName(table: string, row: Row | null): string {
  const key = { profiles: 'email', allowed_emails: 'email', sites: 'name', bank_accounts: 'purpose', company_profiles: 'legal_name' }[table];
  return key ? String(row?.[key] ?? '') : '';
}

/** 변경 전후를 사람이 읽을 수 있는 줄로 바꾼다. */
export function describeChange(before: Row | null, after: Row | null): string[] {
  return Object.keys({ ...before, ...after })
    .filter((key) => !HIDDEN.has(key) && JSON.stringify(before?.[key]) !== JSON.stringify(after?.[key]))
    .filter((key) => before || (after?.[key] !== null && after?.[key] !== ''))
    .map((key) => {
      const label = FIELD_LABEL[key] ?? key;
      if (before && after) return `${label}: ${show(key, before[key])} → ${show(key, after[key])}`;
      return `${label}: ${show(key, (after ?? before)?.[key])}`;
    });
}
