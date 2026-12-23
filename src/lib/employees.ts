import { isDate, type FieldDef } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';

export type Employee = {
  id: string; user_id: string | null; site_id: string | null; name: string; department: string; position: string; duty: string;
  hired_on: string; left_on: string | null;
};
export type EmployeePrivate = { birth: string | null; address: string; phone: string; note: string };
export type EmployeePayroll = {
  bank_name: string; account_no: string; account_holder: string; severance_status: string; severance_settled_on: string | null; interim_settled_on: string | null; interim_note: string;
};
export type EmployeePay = { id: string; effective_from: string; base_pay: number; fixed_overtime_pay: number; other_allowance: number; note: string };

export const BASIC_FIELDS: FieldDef[] = [
  { key: 'name', label: '이름', required: true, max: 50 },
  { key: 'department', label: '부서', max: 50 },
  { key: 'position', label: '직위', max: 50 },
  { key: 'duty', label: '담당업무', max: 100 },
  { key: 'hired_on', label: '입사일', type: 'date', required: true },
  { key: 'left_on', label: '퇴직일', type: 'date' },
];
export const PRIVATE_FIELDS: FieldDef[] = [
  { key: 'birth', label: '생년월일', type: 'date' },
  { key: 'address', label: '주소', max: 200 },
  { key: 'phone', label: '연락처', max: 30 },
  { key: 'note', label: '비고', type: 'textarea', max: 1000 },
];
export const ACCOUNT_FIELDS: FieldDef[] = [
  { key: 'bank_name', label: '은행', max: 50 },
  { key: 'account_no', label: '계좌번호', max: 30, hint: '숫자와 - 만' },
  { key: 'account_holder', label: '예금주', max: 50 },
];
export const SEVERANCE_FIELDS: FieldDef[] = [
  { key: 'interim_settled_on', label: '퇴직금 중간정산한 날(있을 때만)', type: 'date' },
  { key: 'interim_note', label: '중간정산 사유·서류 보관 위치', max: 200, hint: '예: 주택 구입, 인사 서류철' },
  { key: 'severance_status', label: '퇴직할 때의 퇴직금 정산', type: 'select', options: ['해당 없음', '정산 전', '정산 완료'], required: true },
  { key: 'severance_settled_on', label: '퇴직할 때의 정산일', type: 'date' },
];
export const PAYROLL_FIELDS = [...ACCOUNT_FIELDS, ...SEVERANCE_FIELDS];
export const PAY_FIELDS: FieldDef[] = [
  { key: 'base_pay', label: '기본급(원)', type: 'number', required: true },
  { key: 'fixed_overtime_pay', label: '고정연장수당(원)', type: 'number' },
  { key: 'other_allowance', label: '기타수당(원)', type: 'number' },
  { key: 'note', label: '메모', max: 200, hint: '예: 식대 포함, 연봉 조정' },
];
export const WORK_KINDS = ['현장직', '사무직', '대표'] as const;
/** 교육 시간을 정하는 구분. 직원 표가 아니라 training_targets에 저장한다. */
export const WORK_FIELD: FieldDef = { key: 'work_kind', label: '근무 구분', type: 'select', options: [...WORK_KINDS] };
const FIELDS = [...BASIC_FIELDS, WORK_FIELD, ...PRIVATE_FIELDS];

export const RESIDENT_NO_ERROR = '주민등록번호로 보이는 값이 있습니다. 이 시스템에는 저장하지 않으니 지워 주세요.';

type Row = Record<string, string | null>;

/** 직원 한 명의 값을 확인한다. 화면 입력과 엑셀이 같은 기준을 쓴다. */
export function checkEmployee(row: Row): string | undefined {
  for (const { key, label, type, required, max, options } of FIELDS) {
    const value = row[key];
    if (!value) {
      if (required) return `${label}을(를) 입력해 주세요.`;
      continue;
    }
    if (type === 'date' && !isDate(value)) return `${label} 날짜를 확인해 주세요. (예: 2026-01-31)`;
    if (options && !options.includes(value)) return `${label}은(는) ${options.join(', ')} 중 하나로 적어 주세요.`;
    if (max && value.length > max) return `${label}은(는) ${max}자까지 쓸 수 있습니다.`;
    if (hasResidentNo(value)) return `${label}: ${RESIDENT_NO_ERROR}`;
  }
  if (row.left_on && row.hired_on && row.left_on < row.hired_on) return '퇴직일은 입사일보다 빠를 수 없습니다.';
  return undefined;
}

/** 엑셀 칸을 문자열로 바꾼다. 날짜는 날짜 서식, 2026.1.31, 2026/1/31, 20260131을 모두 받는다. */
export function cellText(cell: unknown, isDateColumn: boolean): string | null {
  if (cell === null || cell === undefined) return null;
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  const text = String(cell).trim();
  if (!isDateColumn) return text || null;
  const parts = text.match(/^(\d{4})\s*[-./년]?\s*(\d{1,2})\s*[-./월]?\s*(\d{1,2})\s*[.일]?$/);
  return parts ? `${parts[1]}-${parts[2].padStart(2, '0')}-${parts[3].padStart(2, '0')}` : text || null;
}

export const SHEET_HEADERS = FIELDS.map((f) => f.label);

/** 직원 엑셀을 읽는다. 첫 줄은 제목이고 순서는 상관없다. 문제가 하나라도 있으면 줄 번호와 함께 모두 알려준다. */
export function readSheetRows(sheet: unknown[][]): { rows: Row[]; errors: string[] } {
  const header = (sheet[0] ?? []).map((h) => String(h ?? '').replace(/\s/g, ''));
  const forbidden = header.find((h) => /주민|급여|계좌/.test(h));
  if (forbidden) return { rows: [], errors: [`'${forbidden}' 열은 엑셀로 받지 않습니다. 열을 지우고 다시 올려 주세요.`] };
  const columns = FIELDS.map((f) => ({ ...f, at: header.indexOf(f.label.replace(/\s/g, '')) }));
  const missing = columns.filter((c) => c.required && c.at < 0);
  if (missing.length) return { rows: [], errors: [`첫 줄에 ${missing.map((c) => c.label).join(', ')} 제목이 필요합니다. 양식을 내려받아 써 주세요.`] };

  const rows: Row[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();
  sheet.slice(1).forEach((cells, i) => {
    const row = Object.fromEntries(columns.map((c) => [c.key, c.at < 0 ? null : cellText(cells[c.at], c.type === 'date')]));
    if (Object.values(row).every((v) => !v)) return;
    const error = checkEmployee(row);
    const key = `${row.name}|${row.hired_on}`;
    if (error) errors.push(`${i + 2}번째 줄: ${error}`);
    else if (seen.has(key)) errors.push(`${i + 2}번째 줄: ${row.name} (${row.hired_on} 입사)이 파일 안에 두 번 있습니다.`);
    seen.add(key);
    rows.push(row);
  });
  if (rows.length === 0 && errors.length === 0) errors.push('직원이 한 명도 없습니다. 두 번째 줄부터 적어 주세요.');
  return { rows, errors };
}

/** 문서 작성에서 고를 수 있는 직원. relation은 위임장의 '위임인과의 관계'에 쓴다. */
export type EmployeeOption = {
  id: string; name: string; department: string; duty: string; hired_on: string; left_on: string | null;
  birth: string | null; address: string; phone: string; relation: string; team: string;
};

export function filterEmployees(options: EmployeeOption[], pool: 'active' | 'all', on: string, query: string): EmployeeOption[] {
  const term = query.replace(/\s/g, '');
  return options.filter((e) => (pool === 'all' || !e.left_on || e.left_on >= on) && e.name.replace(/\s/g, '').includes(term)).slice(0, 8);
}
