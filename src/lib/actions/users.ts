"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertAdmin, ForbiddenError } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "@/lib/actions/corp";

const AREAS = ["payroll", "labor_contract", "health_check", "accident", "litigation"] as const;

const userSchema = z.object({
  email: z.string().trim().toLowerCase().email("이메일 형식이 아닙니다."),
  display_name: z.string().trim().min(1, "이름을 입력하세요.").max(100),
  role: z.enum(["admin", "manager", "staff"]),
  department_id: z.string().uuid().nullable(),
  employee_id: z.string().uuid().nullable(),
  is_owner: z.boolean(),
  grants: z.array(z.enum(AREAS)),
});

function parse(fd: FormData) {
  const uuidOrNull = (v: FormDataEntryValue | null) => (v && String(v) !== "" ? String(v) : null);
  return userSchema.parse({
    email: fd.get("email"),
    display_name: fd.get("display_name"),
    role: fd.get("role"),
    department_id: uuidOrNull(fd.get("department_id")),
    employee_id: uuidOrNull(fd.get("employee_id")),
    is_owner: fd.get("is_owner") === "on",
    grants: fd.getAll("grants").map(String),
  });
}

function err(e: unknown): FormState {
  if (e instanceof ForbiddenError) return { error: e.message };
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? "입력값을 확인하세요." };
  const x = e as { message?: string; code?: string };
  if (x.code === "23505") return { error: "이미 등록된 이메일입니다." };
  return { error: x.message ?? String(e) };
}

async function setRoleAndGrants(userId: string, v: z.infer<typeof userSchema>) {
  const supabase = await createClient();
  const now = new Date().toISOString();
  // 역할: 하나만 유지 (부서담당은 담당 부서 포함)
  const { data: roles } = await supabase.from("user_roles").select("id, role, department_id").eq("user_id", userId).is("deleted_at", null);
  const want = { role: v.role, department_id: v.role === "manager" ? v.department_id : null };
  const keep = roles?.find((r) => r.role === want.role && (r.department_id ?? null) === want.department_id);
  for (const r of roles ?? []) {
    if (r.id !== keep?.id) {
      const { error } = await supabase.from("user_roles").update({ deleted_at: now }).eq("id", r.id);
      if (error) throw error;
    }
  }
  if (!keep) {
    const { error } = await supabase.from("user_roles").insert({ user_id: userId, ...want });
    if (error) throw error;
  }
  // 민감 영역 권한
  const { data: grants } = await supabase.from("sensitive_grants").select("id, area").eq("user_id", userId).is("deleted_at", null);
  for (const g of grants ?? []) {
    if (!v.grants.includes(g.area)) {
      const { error } = await supabase.from("sensitive_grants").update({ deleted_at: now }).eq("id", g.id);
      if (error) throw error;
    }
  }
  const toAdd = v.grants.filter((a) => !grants?.some((g) => g.area === a));
  if (toAdd.length) {
    const { error } = await supabase.from("sensitive_grants").insert(toAdd.map((area) => ({ user_id: userId, area })));
    if (error) throw error;
  }
}

/** 사용자 등록. 같은 이메일로 로그인(Google 또는 메일 링크)하면 계정이 연결된다. */
export async function createUser(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await assertAdmin();
    const v = parse(fd);
    if (v.role === "manager" && !v.department_id) return { error: "부서담당은 담당 부서를 골라야 합니다." };
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("users")
      .insert({ email: v.email, display_name: v.display_name, employee_id: v.employee_id, is_owner: v.is_owner })
      .select("id")
      .single();
    if (error) throw error;
    await setRoleAndGrants(data.id, v);
    revalidatePath("/settings/users");
    return { ok: true, message: `${v.display_name} 님을 등록했습니다. 이 이메일로 로그인하면 됩니다.` };
  } catch (e) {
    return err(e);
  }
}

export async function updateUser(_: FormState, fd: FormData): Promise<FormState> {
  try {
    const me = await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const v = parse(fd);
    if (v.role === "manager" && !v.department_id) return { error: "부서담당은 담당 부서를 골라야 합니다." };
    const supabase = await createClient();
    if (id === me.id && v.role !== "admin") {
      return { error: "자기 자신의 관리자 권한은 해제할 수 없습니다. 다른 관리자가 해제하세요." };
    }
    const { error } = await supabase
      .from("users")
      .update({ display_name: v.display_name, employee_id: v.employee_id, is_owner: v.is_owner })
      .eq("id", id);
    if (error) throw error;
    await setRoleAndGrants(id, v);
    revalidatePath("/settings/users");
    return { ok: true, message: "저장했습니다." };
  } catch (e) {
    return err(e);
  }
}

export async function setUserActive(id: string, active: boolean): Promise<FormState> {
  try {
    const me = await assertAdmin();
    if (id === me.id) return { error: "자기 자신은 비활성화할 수 없습니다." };
    const supabase = await createClient();
    const { error } = await supabase.from("users").update({ is_active: active }).eq("id", id);
    if (error) throw error;
    revalidatePath("/settings/users");
    return { ok: true, message: active ? "다시 사용하도록 했습니다." : "사용을 중지했습니다." };
  } catch (e) {
    return err(e);
  }
}
