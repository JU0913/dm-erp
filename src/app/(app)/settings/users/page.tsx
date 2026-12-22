import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { ActiveToggle, UserDialog, type UserRow } from "@/components/settings/user-dialog";
import { AREA_LABEL, requireAdmin, ROLE_LABEL, type Role, type SensitiveArea } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "사용자·권한" };

export default function UsersPage() {
  return <Streamed><Body /></Streamed>;
}

async function Body() {
  await requireAdmin();
  const supabase = await createClient();
  const [{ data: users }, { data: roles }, { data: grants }, { data: departments }, { data: employees }] = await Promise.all([
    supabase.from("users").select("id, email, display_name, employee_id, is_owner, is_active, auth_user_id").is("deleted_at", null).order("display_name"),
    supabase.from("user_roles").select("user_id, role, department_id").is("deleted_at", null),
    supabase.from("sensitive_grants").select("user_id, area").is("deleted_at", null),
    supabase.from("departments").select("id, name").is("deleted_at", null).order("sort"),
    supabase.from("employees").select("id, name").is("deleted_at", null).order("name"),
  ]);
  const rows: UserRow[] = (users ?? []).map((u) => {
    const r = roles?.find((x) => x.user_id === u.id);
    return {
      id: u.id, email: u.email, display_name: u.display_name, employee_id: u.employee_id, is_owner: u.is_owner, is_active: u.is_active,
      role: r?.role ?? "staff", department_id: r?.department_id ?? null,
      grants: (grants ?? []).filter((g) => g.user_id === u.id).map((g) => g.area), linked: !!u.auth_user_id,
    };
  });
  const deptName = (id: string | null) => departments?.find((d) => d.id === id)?.name;

  return (
    <>
      <PageHeader
        title="사용자·권한"
        description="역할은 서버와 DB 양쪽에서 확인합니다. 민감 정보(급여·근로계약·건강진단·산업재해·소송)는 지정한 사람만 봅니다."
        actions={<UserDialog departments={departments ?? []} employees={employees ?? []} />}
      />
      <Card className="px-2 py-2 sm:px-4">
        <Table>
          <THead><tr><TH>이름</TH><TH>이메일</TH><TH>역할</TH><TH>민감 정보</TH><TH>상태</TH><TH /></tr></THead>
          <TBody>
            {rows.map((u) => (
              <TR key={u.id} className={u.is_active ? "" : "opacity-50"}>
                <TD className="min-w-32 font-medium">{u.display_name}</TD>
                <TD className="text-muted-foreground">{u.email}</TD>
                <TD className="whitespace-nowrap">
                  {ROLE_LABEL[u.role as Role]}
                  {u.department_id && <span className="text-xs text-muted-foreground"> · {deptName(u.department_id)}</span>}
                </TD>
                <TD>
                  {u.is_owner ? <Badge>대표(전체)</Badge> : u.grants.length ? (
                    <span className="flex flex-wrap gap-1">{u.grants.map((g) => <Badge key={g} variant="outline">{AREA_LABEL[g as SensitiveArea]}</Badge>)}</span>
                  ) : <span className="text-xs text-muted-foreground">없음</span>}
                </TD>
                <TD>{!u.is_active ? <Badge variant="muted">중지</Badge> : u.linked ? <Badge variant="success">로그인함</Badge> : <Badge variant="warning">로그인 전</Badge>}</TD>
                <TD className="whitespace-nowrap text-right">
                  <ActiveToggle id={u.id} active={u.is_active} />
                  <UserDialog user={u} departments={departments ?? []} employees={employees ?? []} />
                </TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </>
  );
}
