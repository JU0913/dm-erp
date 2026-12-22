import Link from "next/link";
import { FilePlus2 } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { listTemplates, STATUS_LABEL, type DocumentStatus } from "@/lib/documents";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { EmptyState } from "@/components/page";
import { formatKoDate } from "@/lib/utils";

export const STATUS_VARIANT: Record<DocumentStatus, "muted" | "success" | "warning" | "danger"> = {
  draft: "warning",
  issued: "success",
  superseded: "muted",
  void: "danger",
};

export async function DocumentList({ templateKey, status, q }: { templateKey?: string; status?: string; q?: string }) {
  const supabase = await createClient();
  const templates = await listTemplates();
  const tpl = templateKey ? templates.find((t) => t.key === templateKey) : undefined;

  let query = supabase
    .from("documents")
    .select("id, doc_no, title, issued_on, status, revision_no, template_id, site_id, created_at, sites(name)")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(200);
  if (tpl) query = query.eq("template_id", tpl.id);
  if (status && status in STATUS_LABEL) query = query.eq("status", status);
  if (q) query = query.or(`title.ilike.%${q.replace(/[%,()]/g, "")}%,doc_no.ilike.%${q.replace(/[%,()]/g, "")}%`);
  const { data, error } = await query;
  if (error) throw error;
  const nameOf = (id: string) => templates.find((t) => t.id === id)?.name ?? "";

  return (
    <div className="space-y-4">
      <form className="flex flex-wrap gap-2" role="search">
        {!templateKey || !tpl ? (
          <select name="template" defaultValue={templateKey ?? ""} className="h-10 rounded-xl border border-input bg-card px-3 text-sm">
            <option value="">전체 양식</option>
            {templates.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
          </select>
        ) : (
          <input type="hidden" name="template" value={templateKey} />
        )}
        <select name="status" defaultValue={status ?? ""} className="h-10 rounded-xl border border-input bg-card px-3 text-sm">
          <option value="">전체 상태</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <input name="q" defaultValue={q} placeholder="제목·문서번호 검색" className="h-10 min-w-0 flex-1 rounded-xl border border-input bg-card px-3 text-sm sm:max-w-xs" />
        <Button variant="outline" type="submit">검색</Button>
      </form>

      {(data ?? []).length === 0 ? (
        <EmptyState title="문서가 없습니다">
          <Button asChild size="sm" className="mt-3">
            <Link href={tpl ? `/documents/new?template=${tpl.key}` : "/documents/new"}><FilePlus2 /> 새 문서 작성</Link>
          </Button>
        </EmptyState>
      ) : (
        <Card className="divide-y overflow-hidden">
          {data!.map((d) => (
            <Link key={d.id} href={`/documents/${d.id}`} className="flex flex-col gap-1 px-4 py-3 hover:bg-muted/40 sm:flex-row sm:items-center sm:gap-4">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                <Badge variant={STATUS_VARIANT[d.status as DocumentStatus]}>{STATUS_LABEL[d.status as DocumentStatus]}</Badge>
                <span className="truncate font-medium">{d.title || nameOf(d.template_id)}</span>
              </div>
              <div className="flex flex-wrap gap-x-3 text-xs text-muted-foreground sm:text-sm">
                <span>{nameOf(d.template_id)}</span>
                <span className="tabular-nums">{d.doc_no ?? "번호 없음"}</span>
                <span>{(d.sites as unknown as { name: string } | null)?.name}</span>
                <span className="tabular-nums">{formatKoDate(d.issued_on)}</span>
              </div>
            </Link>
          ))}
        </Card>
      )}
    </div>
  );
}
