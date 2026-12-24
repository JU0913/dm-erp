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

/** 관리자도 따로 지정받아야 보는 민감 영역. DB의 sensitive_area와 같다. */
export const GRANT_AREAS = [
  { area: 'payroll', title: '급여·계좌를 볼 수 있는 사람', short: '급여·계좌', what: '전 직원의 급여와 계좌를' },
  { area: 'labor_contract', title: '근로계약서·사직서를 볼 수 있는 사람', short: '근로계약', what: '전 직원의 근로계약서와 사직서 기록을' },
  { area: 'health_check', title: '건강진단을 볼 수 있는 사람', short: '건강진단', what: '일반·특수건강진단 기록과 결과표, 근골격계 증상조사 답을' },
  { area: 'accident', title: '산업재해를 볼 수 있는 사람', short: '산업재해', what: '산업재해 기록을' },
  { area: 'litigation', title: '법률분쟁을 볼 수 있는 사람', short: '법률분쟁', what: '소송과 분쟁 기록을' },
] as const;
export type GrantArea = (typeof GRANT_AREAS)[number]['area'];
