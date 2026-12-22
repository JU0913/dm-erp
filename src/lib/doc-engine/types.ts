export type FieldType = 'text' | 'textarea' | 'date' | 'number' | 'employee' | 'rows';
export type DocField = {
  key: string; label: string; type: FieldType; required?: boolean; max?: number; hint?: string; default?: string;
  /** 이 날짜 항목보다 빠를 수 없다. */
  after?: string;
  /** type이 employee일 때 고를 수 있는 범위와, 고르면 채울 항목({ 입력 항목: 직원 항목 }). */
  pool?: 'active' | 'all'; fill?: Record<string, string>;
  /** type이 rows일 때의 열과, 합계를 낼 열. */
  columns?: DocField[]; sum?: string;
};
export type RowValue = Record<string, string | number | null>;
export type DocInput = Record<string, string | number | null | RowValue[]>;

export type DocContext = {
  company: Record<string, unknown>;
  site: Record<string, unknown>;
  input: DocInput;
  issued_on: string;
  doc_no: string | null;
  logoUrl?: string;
  sealUrl?: string;
};

export type TemplateVersion = {
  id: string; version: number; title_field: string; required_company: string[]; fields_schema: DocField[]; body_html: string;
};
