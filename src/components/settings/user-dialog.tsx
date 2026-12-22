"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { createUser, setUserActive, updateUser } from "@/lib/actions/users";
import { useFormToast } from "@/components/corp/form-bits";

const AREAS = [
  ["payroll", "급여"], ["labor_contract", "근로계약"], ["health_check", "건강진단"], ["accident", "산업재해"], ["litigation", "소송"],
] as const;

export interface UserRow {
  id: string; email: string; display_name: string; employee_id: string | null; is_owner: boolean; is_active: boolean;
  role: string; department_id: string | null; grants: string[]; linked: boolean;
}

export function UserDialog({ user, departments, employees }: {
  user?: UserRow; departments: { id: string; name: string }[]; employees: { id: string; name: string }[];
}) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(user ? updateUser : createUser, null);
  const [role, setRole] = useState(user?.role ?? "staff");
  useFormToast(state, () => setOpen(false));
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{user ? <Button variant="outline" size="sm">수정</Button> : <Button>사용자 등록</Button>}</DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogTitle>{user ? "사용자 수정" : "사용자 등록"}</DialogTitle>
        <DialogDescription>등록한 이메일로 Google 또는 메일 링크 로그인을 하면 사용할 수 있습니다.</DialogDescription>
        <form action={action} className="space-y-3">
          {user && <input type="hidden" name="id" value={user.id} />}
          <div className="space-y-1.5">
            <Label htmlFor="u-email">이메일 *</Label>
            <Input id="u-email" name="email" type="email" required defaultValue={user?.email} readOnly={!!user} />
          </div>
          <div className="space-y-1.5"><Label htmlFor="u-name">이름 *</Label><Input id="u-name" name="display_name" required defaultValue={user?.display_name} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="u-role">역할 *</Label>
              <NativeSelect id="u-role" name="role" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="admin">대표/관리자</option><option value="manager">부서담당</option><option value="staff">직원</option>
              </NativeSelect>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="u-dept">담당 부서 {role === "manager" && "*"}</Label>
              <NativeSelect id="u-dept" name="department_id" defaultValue={user?.department_id ?? ""} disabled={role !== "manager"}>
                <option value="">없음</option>
                {departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
              </NativeSelect>
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="u-emp">직원 연결</Label>
            <NativeSelect id="u-emp" name="employee_id" defaultValue={user?.employee_id ?? ""}>
              <option value="">연결 안 함</option>
              {employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}
            </NativeSelect>
            <p className="text-xs text-muted-foreground">연결하면 본인 대상 증명서를 볼 수 있습니다.</p>
          </div>
          <fieldset className="space-y-2 rounded-xl border p-3">
            <legend className="px-1 text-sm font-medium">민감 정보 조회</legend>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" name="is_owner" defaultChecked={user?.is_owner} /> 대표 (모든 민감 정보 자동 조회)
            </label>
            <div className="flex flex-wrap gap-x-4 gap-y-1.5">
              {AREAS.map(([k, l]) => (
                <label key={k} className="flex items-center gap-1.5 text-sm">
                  <input type="checkbox" name="grants" value={k} defaultChecked={user?.grants.includes(k)} /> {l}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>취소</Button>
            <Button type="submit" disabled={pending}>저장</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function ActiveToggle({ id, active }: { id: string; active: boolean }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (active && !window.confirm("이 사용자의 사용을 중지할까요?")) return;
        start(async () => {
          const r = await setUserActive(id, !active);
          if (r?.error) toast.error(r.error);
          else { toast.success(r?.message ?? ""); router.refresh(); }
        });
      }}
    >
      {active ? "사용 중지" : "다시 사용"}
    </Button>
  );
}
