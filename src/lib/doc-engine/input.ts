import { isDate } from '@/lib/company';
import type { DocField, DocInput, RowValue } from './types';

/** 주민등록번호로 보이는 값. 이 시스템에는 저장하지 않는다. 서울 법인등록번호(110111-…)는 예외로 둔다. */
export function residentNos(value: string): { index: number; length: number }[] {
  return [...value.matchAll(/(?<!\d)(\d{2})(\d{2})(\d{2})\s*-?\s*[1-8]\d{6}(?!\d)/g)]
    .filter(([whole, , month, day]) => Number(month) >= 1 && Number(month) <= 12 && Number(day) >= 1 && Number(day) <= 31 && !/^1[13]011[1-9]/.test(whole))
    .map((m) => ({ index: m.index, length: m[0].length }));
}
export const hasResidentNo = (value: string): boolean => residentNos(value).length > 0;

function readValue(field: DocField, raw: unknown): { value: string | number | null; error?: string } {
  const text = typeof raw === 'string' || typeof raw === 'number' ? String(raw).trim() : '';
  if (!text) return { value: null };
  if (field.max && text.length > field.max) return { value: text, error: `${field.label}은(는) ${field.max}자까지 쓸 수 있습니다.` };
  if (field.type === 'date') return isDate(text) ? { value: text } : { value: null, error: `${field.label} 날짜를 확인해 주세요.` };
  if (field.type === 'number') {
    const digits = text.replaceAll(',', '');
    return /^\d{1,15}$/.test(digits) ? { value: Number(digits) } : { value: null, error: `${field.label}은(는) 숫자로 입력해 주세요.` };
  }
  if (hasResidentNo(text)) return { value: null, error: `${field.label}에 주민등록번호가 들어 있습니다. 이 시스템에는 저장하지 않으니 지워 주세요.` };
  return { value: text };
}

/** 양식 정의에 있는 항목만 골라 형식을 확인한다. 빈 필수 항목은 초안에서 허용하고 발행할 때 막는다. */
export function readInput(fields: DocField[], raw: Record<string, unknown>): { input: DocInput; error?: string } {
  const input: DocInput = {};
  for (const field of fields) {
    if (field.type === 'rows') {
      const rows: RowValue[] = [];
      for (const [i, item] of (Array.isArray(raw[field.key]) ? (raw[field.key] as unknown[]) : []).slice(0, 200).entries()) {
        const row: RowValue = {};
        for (const column of field.columns ?? []) {
          const { value, error } = readValue(column, (item as Record<string, unknown>)?.[column.key]);
          if (error) return { input, error: `${field.label} ${i + 1}번: ${error}` };
          row[column.key] = value;
        }
        const filled = (field.columns ?? []).filter((c) => row[c.key] !== null && row[c.key] !== c.default);
        if (filled.length === 0) continue; // 비워 둔 줄은 저장하지 않는다.
        const missing = field.columns?.find((c) => c.required && row[c.key] === null);
        if (missing) return { input, error: `${field.label} ${i + 1}번: ${missing.label}을(를) 입력해 주세요.` };
        rows.push(row);
      }
      input[field.key] = rows;
      continue;
    }
    const { value, error } = readValue(field, raw[field.key]);
    if (error) return { input, error };
    input[field.key] = value;
    const start = field.after ? input[field.after] : null;
    if (value && start && value < start) return { input, error: `${field.label}은(는) ${fields.find((f) => f.key === field.after)?.label}보다 빠를 수 없습니다.` };
  }
  return { input };
}
