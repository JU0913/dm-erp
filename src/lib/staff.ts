// 직원명부를 부서와 직급 순서로 나눈다. 부서 순서는 2026-12-28에 사용자가 정했다.
import type { Employee } from '@/lib/employees';

export type StaffOrder = { departments: string[]; ranks: string[] };
export const DEFAULT_ORDER: StaffOrder = {
  departments: ['대표', '임원', '영업부', '회계팀', '판금부', '도장부', '정비부'],
  ranks: ['대표이사', '부사장', '전무', '상무', '이사', '공장장', '부장', '차장', '과장', '대리', '주임', '사원'],
};
export const NO_DEPARTMENT = '부서 없음';
const list = (raw: unknown): string[] => [...new Set((Array.isArray(raw) ? raw : []).map((v) => String(v).trim().slice(0, 50)).filter(Boolean))].slice(0, 40);
export function readStaffOrder(raw: unknown): StaffOrder {
  const v = (raw ?? {}) as Partial<StaffOrder>;
  const [departments, ranks] = [list(v.departments), list(v.ranks)];
  return { departments: departments.length ? departments : DEFAULT_ORDER.departments, ranks: ranks.length ? ranks : DEFAULT_ORDER.ranks };
}
const bare = (name: string) => name.replace(/\s/g, '').replace(/(부|팀|과|실)$/, '');
type Staff = Pick<Employee, 'name' | 'department' | 'position' | 'hired_on'>;
/** '판금'과 '판금부'는 같은 부서다. 부서 칸이 비었으면 직위로 대표와 임원을 알아본다. 순서에 없는 부서는 적힌 이름 그대로 둔다. */
export function departmentOf(e: Pick<Staff, 'department' | 'position'>, { departments }: StaffOrder): string {
  const written = e.department.trim();
  const found = departments.find((d) => d === written) ?? (written && departments.find((d) => bare(d) === bare(written)));
  if (found) return found;
  if (written) return written;
  if (/^대표/.test(e.position) && departments.includes('대표')) return '대표';
  if (/^(부사장|전무|상무|이사|감사|사내이사)/.test(e.position) && departments.includes('임원')) return '임원';
  return NO_DEPARTMENT;
}
export function rankIndex(position: string, { ranks }: StaffOrder): number {
  const name = position.replace(/\s/g, '');
  const at = ranks.findIndex((r) => r === name);
  return at >= 0 ? at : /^대표/.test(name) ? 0 : ranks.length;
}
/** 직급이 높은 순서, 같으면 먼저 입사한 순서. */
export const byRank = (order: StaffOrder) => (a: Staff, b: Staff) => rankIndex(a.position, order) - rankIndex(b.position, order) || a.hired_on.localeCompare(b.hired_on) || a.name.localeCompare(b.name, 'ko');
export function groupStaff<T extends Staff>(staff: T[], order: StaffOrder): { name: string; people: T[] }[] {
  const extra = [...new Set(staff.map((e) => departmentOf(e, order)))].filter((d) => !order.departments.includes(d)).sort((a, b) => Number(a === NO_DEPARTMENT) - Number(b === NO_DEPARTMENT) || a.localeCompare(b, 'ko'));
  return [...order.departments, ...extra].map((name) => ({ name, people: staff.filter((e) => departmentOf(e, order) === name).sort(byRank(order)) }));
}
export function tenure(hired: string, today: string): string {
  if (hired > today) return '입사 예정';
  const [y, m, d] = hired.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const months = (ty - y) * 12 + tm - m - Number(td < d);
  if (months < 1) return '1개월 미만';
  return [months >= 12 && `${Math.floor(months / 12)}년`, months % 12 && `${months % 12}개월`].filter(Boolean).join(' ');
}
/** 앞으로 며칠 안에 돌아오는 입사일. */
export function anniversaries<T extends Staff>(staff: T[], today: string, days: number): { person: T; day: string; years: number }[] {
  const limit = Date.parse(today) + days * 86_400_000;
  return staff.flatMap((person) => [0, 1].map((n) => { const year = Number(today.slice(0, 4)) + n; const raw = `${year}${person.hired_on.slice(4)}`; const day = raw.endsWith('-02-29') && new Date(Date.UTC(year, 1, 29)).getUTCMonth() !== 1 ? `${year}-02-28` : raw; return { person, day, years: year - Number(person.hired_on.slice(0, 4)) }; }))
    .filter((x) => x.years > 0 && x.day >= today && Date.parse(x.day) <= limit).sort((a, b) => a.day.localeCompare(b.day));
}
