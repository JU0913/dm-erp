import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type Role = "admin" | "manager" | "staff";
export type SensitiveArea = "payroll" | "labor_contract" | "health_check" | "accident" | "litigation";

export interface CurrentUser {
  id: string;
  authUserId: string;
  email: string;
  displayName: string;
  employeeId: string | null;
  isOwner: boolean;
  roles: Role[];
  managedDepartmentIds: string[];
  grants: SensitiveArea[];
  isAdmin: boolean;
  isManager: boolean;
}

/** 요청당 한 번만 조회. 로그인 안 했으면 /login, 등록되지 않은 계정이면 /no-access. */
export const getCurrentUser = cache(async (): Promise<CurrentUser> => {
  const user = await findCurrentUser();
  if (user === "anonymous") redirect("/login");
  if (user === "unregistered") redirect("/no-access");
  return user;
});

export const findCurrentUser = cache(async (): Promise<CurrentUser | "anonymous" | "unregistered"> => {
  const supabase = await createClient();
  const { data: claimsData } = await supabase.auth.getClaims();
  const sub = claimsData?.claims?.sub;
  if (!sub) return "anonymous";

  const { data: row } = await supabase
    .from("users")
    .select("id, email, display_name, employee_id, is_owner, is_active, deleted_at")
    .eq("auth_user_id", sub)
    .maybeSingle();
  if (!row || !row.is_active || row.deleted_at) return "unregistered";

  const [{ data: roles }, { data: grants }] = await Promise.all([
    supabase.from("user_roles").select("role, department_id").eq("user_id", row.id).is("deleted_at", null),
    supabase.from("sensitive_grants").select("area").eq("user_id", row.id).is("deleted_at", null),
  ]);
  const roleList = [...new Set((roles ?? []).map((r) => r.role as Role))];
  return {
    id: row.id,
    authUserId: sub,
    email: row.email,
    displayName: row.display_name,
    employeeId: row.employee_id,
    isOwner: row.is_owner,
    roles: roleList,
    managedDepartmentIds: (roles ?? []).filter((r) => r.role === "manager" && r.department_id).map((r) => r.department_id!),
    grants: (grants ?? []).map((g) => g.area as SensitiveArea),
    isAdmin: roleList.includes("admin"),
    isManager: roleList.includes("manager"),
  };
});

/** 서버 액션·화면용 권한 확인. DB(RLS)도 같은 규칙으로 막는다. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user.isAdmin) redirect("/forbidden");
  return user;
}

export class ForbiddenError extends Error {
  constructor(message = "권한이 없습니다.") {
    super(message);
  }
}

export async function assertAdmin(): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user.isAdmin) throw new ForbiddenError("관리자만 할 수 있습니다.");
  return user;
}

export const ROLE_LABEL: Record<Role, string> = { admin: "대표/관리자", manager: "부서담당", staff: "직원" };
export const AREA_LABEL: Record<SensitiveArea, string> = {
  payroll: "급여",
  labor_contract: "근로계약",
  health_check: "건강진단",
  accident: "산업재해",
  litigation: "소송",
};
