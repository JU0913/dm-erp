export const ROLES = ['admin', 'manager', 'staff'] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABEL: Record<Role, string> = {
  admin: '대표/관리자',
  manager: '부서담당',
  staff: '직원',
};

export function isRole(value: unknown): value is Role {
  return ROLES.includes(value as Role);
}
