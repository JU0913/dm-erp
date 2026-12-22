import { z } from "zod";

export const fieldSchema = z.object({
  key: z.string().regex(/^[a-z][a-z0-9_]*$/),
  label: z.string().min(1),
  type: z.enum(["text", "textarea", "date", "number", "money", "select", "employee"]),
  required: z.boolean().optional(),
  options: z.array(z.string()).optional(),
  default: z.string().optional(),
  placeholder: z.string().optional(),
  rows: z.number().optional(),
  /** 이 값이 문서 제목이 된다 */
  titleSource: z.boolean().optional(),
  /** 문서 대상 직원 (재직증명서 등): 대상 본인이 문서를 조회할 수 있다 */
  subject: z.boolean().optional(),
  showIf: z.object({ key: z.string(), equals: z.string() }).optional(),
  autofill: z.object({ from: z.string(), prop: z.string() }).optional(),
});
export type Field = z.infer<typeof fieldSchema>;
export const fieldsSchema = z.array(fieldSchema);

/** 직원 선택 시 문서에 고정되는 값 (발행 시점 인사 정보) */
export interface EmployeeValue {
  id: string;
  name: string;
  department: string | null;
  position: string | null;
  job_title: string | null;
  hired_on: string | null;
  left_on: string | null;
}

export type DocInput = Record<string, unknown>;

export function parseFields(raw: unknown): Field[] {
  const r = fieldsSchema.safeParse(raw);
  return r.success ? r.data : [];
}

export function defaultInput(fields: Field[]): DocInput {
  const input: DocInput = {};
  for (const f of fields) if (f.default !== undefined) input[f.key] = f.default;
  return input;
}

export function isFieldVisible(f: Field, input: DocInput): boolean {
  if (!f.showIf) return true;
  return String(input[f.showIf.key] ?? "") === f.showIf.equals;
}

/** 입력값을 스키마에 맞게 정리하고, 빠진 필수 항목 목록을 돌려준다 */
export function normalizeInput(fields: Field[], raw: DocInput): { input: DocInput; missing: Field[] } {
  const input: DocInput = {};
  const missing: Field[] = [];
  for (const f of fields) {
    let v = raw[f.key];
    if (!isFieldVisible(f, raw)) v = undefined;
    if (f.type === "employee") {
      v = v && typeof v === "object" && "id" in (v as object) ? v : undefined;
    } else if (f.type === "number" || f.type === "money") {
      const n = typeof v === "string" ? Number(v.replace(/[,\s원]/g, "")) : Number(v);
      v = v === "" || v == null || !Number.isFinite(n) ? undefined : n;
    } else if (f.type === "date") {
      v = typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined;
    } else if (f.type === "select") {
      v = typeof v === "string" && (f.options ?? []).includes(v) ? v : undefined;
    } else {
      v = typeof v === "string" ? v.slice(0, 20000) : undefined;
      if (typeof v === "string" && v.trim() === "") v = undefined;
    }
    if (v !== undefined) input[f.key] = v;
    else if (f.required && isFieldVisible(f, raw)) missing.push(f);
  }
  return { input, missing };
}

export function titleFrom(fields: Field[], input: DocInput, fallback: string): string {
  const parts: string[] = [];
  for (const f of fields) {
    if (!f.titleSource) continue;
    const v = input[f.key];
    if (typeof v === "string" && v.trim()) parts.push(v.trim());
  }
  const subject = fields.find((f) => f.subject);
  const emp = subject ? (input[subject.key] as EmployeeValue | undefined) : undefined;
  if (emp?.name) parts.push(emp.name);
  return (parts.join(" · ") || fallback).slice(0, 200);
}

export function subjectEmployeeId(fields: Field[], input: DocInput): string | null {
  const subject = fields.find((f) => f.subject);
  const emp = subject ? (input[subject.key] as EmployeeValue | undefined) : undefined;
  return emp?.id ?? null;
}
