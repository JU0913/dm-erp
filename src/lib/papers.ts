// 근로계약서와 사직서 기록. 파일에는 주민등록번호가 있을 수 있어 올리지 않고 날짜와 보관 위치만 적는다.
import type { FieldDef } from '@/lib/company';
import { addDays } from '@/lib/dates';
import { ACCOUNT_FIELDS, PAY_FIELDS } from '@/lib/employees';

export type Paper = {
  id: string; employee_id: string; kind: 'contract' | 'resign'; contract_type: string | null; reason: string | null;
  signed_on: string | null; start_on: string | null; end_on: string | null; delivered_on: string | null; place: string; note: string;
};
export const PAPER_COLUMNS = 'id, employee_id, kind, contract_type, reason, signed_on, start_on, end_on, delivered_on, place, note';
export const FIXED_TERM = '계약직(기간 있음)';
export const CONTRACT_FIELDS: FieldDef[] = [
  { key: 'contract_type', label: '계약 종류', type: 'select', options: ['정규직(기간 없음)', FIXED_TERM, '단시간(아르바이트)'], required: true },
  { key: 'start_on', label: '계약 시작일', type: 'date', required: true },
  { key: 'end_on', label: '계약 끝나는 날(기간이 있을 때만)', type: 'date' },
  { key: 'signed_on', label: '서명한 날', type: 'date' },
  { key: 'delivered_on', label: '직원에게 1부 준 날', type: 'date' },
  { key: 'place', label: '계약서 보관 위치', max: 200, hint: '예: 인사 서류철, 구글 드라이브 04_인사' },
  { key: 'note', label: '메모', max: 500, hint: '예: 급여 인상으로 다시 작성' },
];
export const RESIGN_FIELDS: FieldDef[] = [
  { key: 'reason', label: '퇴사 구분', type: 'select', options: ['본인 사정', '계약 만료', '권고사직', '정년', '해고', '기타'], required: true },
  { key: 'end_on', label: '마지막 근무일(퇴직일)', type: 'date', required: true },
  { key: 'signed_on', label: '사직서 받은 날', type: 'date' },
  { key: 'place', label: '사직서 보관 위치', max: 200, hint: '예: 인사 서류철' },
  { key: 'note', label: '메모', max: 500 },
];
export const paperFields = (kind: Paper['kind']) => (kind === 'contract' ? CONTRACT_FIELDS : RESIGN_FIELDS);

/** 직원을 추가할 때 함께 적을 수 있는 것. 모두 비워도 된다. */
export const EXTRA_FIELDS = {
  contract: CONTRACT_FIELDS.filter((f) => !['start_on', 'note'].includes(f.key)), pay: PAY_FIELDS, account: ACCOUNT_FIELDS,
};
export const extraFields = (part: keyof typeof EXTRA_FIELDS): FieldDef[] =>
  EXTRA_FIELDS[part].map((f) => ({ ...f, key: `${part}.${f.key}`, required: false, label: part === 'pay' && f.key === 'note' ? '급여 메모' : f.label }));

export function checkPaper(kind: Paper['kind'], v: Record<string, unknown>, hired: string): string | undefined {
  const [start, end] = [v.start_on, v.end_on].map((x) => (x ? String(x) : ''));
  if (kind === 'resign') return end < hired ? '퇴직일은 입사일보다 빠를 수 없습니다.' : undefined;
  if (v.contract_type === FIXED_TERM && !end) return '계약직은 계약이 끝나는 날을 입력해 주세요.';
  if (end && end < start) return '계약 끝나는 날은 시작일보다 빠를 수 없습니다.';
  return undefined;
}

/** 퇴직금 등을 모두 줘야 하는 날. 퇴직한 날부터 14일(근로기준법 제36조). */
export const settleBy = (left: string) => addDays(left, 14);
