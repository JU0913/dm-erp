import { isRole, ROLE_LABEL } from '@/lib/roles';

export type Row = Record<string, unknown>;

export const TABLE_LABEL: Record<string, string> = {
  profiles: '사용자',
  allowed_emails: '초대',
  sensitive_grants: '민감 영역 권한',
};
export const ACTION_LABEL: Record<string, string> = {
  insert: '등록', update: '수정', delete: '삭제', issue: '발행', print: '인쇄',
};
const FIELD_LABEL: Record<string, string> = {
  email: '이메일', role: '역할', display_name: '이름', deleted_at: '사용 중지·취소', area: '영역',
};
const HIDDEN = new Set(['id', 'user_id', 'created_at', 'created_by', 'updated_at']);

function show(key: string, value: unknown) {
  if (key === 'deleted_at') return value ? '예' : '아니요';
  if (key === 'role' && isRole(value)) return ROLE_LABEL[value];
  return value === null || value === undefined || value === '' ? '없음' : String(value);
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
