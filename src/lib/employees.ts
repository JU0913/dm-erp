import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { EmployeeValue } from "@/lib/doc-engine/fields";

/** 문서 작성용 직원 목록 (RLS: 관리자 전체, 부서담당 자기 부서, 직원 본인) */
export async function listEmployeesForPicker(): Promise<EmployeeValue[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("employees")
    .select("id, name, position, job_title, hired_on, left_on, departments(name)")
    .is("deleted_at", null)
    .order("name");
  if (error) throw error;
  return (data ?? []).map((e) => ({
    id: e.id,
    name: e.name,
    department: (e.departments as unknown as { name: string } | null)?.name ?? null,
    position: e.position,
    job_title: e.job_title,
    hired_on: e.hired_on,
    left_on: e.left_on,
  }));
}
