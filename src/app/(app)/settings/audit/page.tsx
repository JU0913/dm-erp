import { PageHeader, Streamed } from "@/components/page";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatKoDateTime } from "@/lib/utils";

export const metadata = { title: "변경 기록" };

const TABLE_LABEL: Record<string, string> = {
  company_profiles: "회사정보", brand_assets: "로고·직인", bank_accounts: "계좌", sites: "사업장", documents: "문서",
  users: "사용자", user_roles: "역할", sensitive_grants: "민감권한", employees: "직원", departments: "부서",
  document_templates: "양식", template_versions: "양식 버전", files: "파일", approval_lines: "결재선",
};
const ACTION_LABEL: Record<string, string> = { insert: "추가", update: "수정", soft_delete: "삭제", delete: "삭제" };

function changedKeys(before: Record<string, unknown> | null, after: Record<string, unknown> | null) {
  if (!before || !after) return [];
  return Object.keys(after).filter((k) => !["updated_at"].includes(k) && JSON.stringify(before[k]) !== JSON.stringify(after[k]));
}

export default function AuditPage({ searchParams }: PageProps<"/settings/audit">) {
  return (
    <>
      <PageHeader title="변경 기록" description="모든 추가·수정·삭제가 DB 에서 자동으로 기록됩니다. 기록은 고칠 수 없습니다." />
      <Streamed><Body searchParams={searchParams} /></Streamed>
    </>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/settings/audit">["searchParams"] }) {
  await requireAdmin();
  const sp = await searchParams;
  const table = typeof sp.table === "string" && sp.table in TABLE_LABEL ? sp.table : undefined;
  const supabase = await createClient();
  let q = supabase.from("audit_logs").select("id, actor_id, table_name, row_id, action, before, after, at").order("id", { ascending: false }).limit(200);
  if (table) q = q.eq("table_name", table);
  const [{ data: logs, error }, { data: users }] = await Promise.all([q, supabase.from("users").select("id, display_name")]);
  if (error) throw error;
  const who = (id: string | null) => (id ? users?.find((u) => u.id === id)?.display_name ?? "알 수 없음" : "시스템");

  return (
    <div className="space-y-3">
      <form className="flex gap-2">
        <select name="table" defaultValue={table ?? ""} className="h-10 rounded-xl border border-input bg-card px-3 text-sm">
          <option value="">전체</option>
          {Object.entries(TABLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <button className="h-10 rounded-xl border bg-card px-4 text-sm hover:bg-muted" type="submit">보기</button>
      </form>
      <Card className="px-2 py-2 sm:px-4">
        <Table>
          <THead><tr><TH>시각</TH><TH>사람</TH><TH>대상</TH><TH>작업</TH><TH>바뀐 항목</TH></tr></THead>
          <TBody>
            {(logs ?? []).map((l) => (
              <TR key={l.id}>
                <TD className="whitespace-nowrap tabular-nums text-muted-foreground">{formatKoDateTime(l.at)}</TD>
                <TD className="whitespace-nowrap">{who(l.actor_id)}</TD>
                <TD className="whitespace-nowrap">{TABLE_LABEL[l.table_name] ?? l.table_name}</TD>
                <TD><Badge variant={l.action === "soft_delete" ? "danger" : l.action === "insert" ? "success" : "muted"}>{ACTION_LABEL[l.action] ?? l.action}</Badge></TD>
                <TD className="max-w-md truncate text-xs text-muted-foreground">{changedKeys(l.before, l.after).join(", ")}</TD>
              </TR>
            ))}
          </TBody>
        </Table>
      </Card>
    </div>
  );
}
