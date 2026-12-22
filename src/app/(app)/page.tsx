import Link from "next/link";
import { AlertTriangle, CalendarClock, FilePlus2, FileText, ListChecks } from "lucide-react";
import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { STATUS_VARIANT } from "@/components/documents/document-list";
import { getCurrentUser } from "@/lib/auth";
import { getContext, STATUS_LABEL, type DocumentStatus } from "@/lib/documents";
import { getSelectedSite } from "@/lib/sites";
import { createClient } from "@/lib/supabase/server";
import { formatKoDate, todaySeoul } from "@/lib/utils";

export default function HomePage() {
  return <Streamed><Body /></Streamed>;
}

const CHECK_PATHS: [string, string][] = [
  ["company.ceo_name", "대표자"], ["company.biz_no", "사업자등록번호"], ["company.phone", "대표 전화"],
  ["site.address_detail", "사업장 상세주소"], ["site.phone", "사업장 전화"], ["bank.account_no", "계좌"],
];

async function Body() {
  const user = await getCurrentUser();
  const site = await getSelectedSite();
  const supabase = await createClient();
  const today = todaySeoul();
  const [{ data: recent }, ctx] = await Promise.all([
    supabase.from("documents").select("id, title, doc_no, status, issued_on").is("deleted_at", null).order("created_at", { ascending: false }).limit(6),
    site ? getContext(site.id, today) : Promise.resolve(null),
  ]);
  const missing = ctx
    ? CHECK_PATHS.filter(([p]) => {
        const [a, b] = p.split(".");
        const v = (ctx as unknown as Record<string, Record<string, unknown>>)[a]?.[b];
        return v == null || v === "";
      })
    : [];

  return (
    <>
      <PageHeader
        title={`${user.displayName.replace(/\(.*\)$/, "")}님, 안녕하세요`}
        description={`${formatKoDate(today)} · ${site?.name ?? ""} · ${String(ctx?.company.legal_name ?? "")}`}
        actions={<Button asChild><Link href="/documents/new"><FilePlus2 /> 새 문서</Link></Button>}
      />
      <div className="grid gap-4 md:grid-cols-2">
        {user.isAdmin && missing.length > 0 && (
          <Card className="border-amber-200 bg-amber-50/60 md:col-span-2">
            <CardContent className="flex gap-3 pt-5 text-sm">
              <AlertTriangle className="mt-0.5 size-5 shrink-0 text-amber-600" />
              <div>
                <p className="font-medium">회사정보에 비어 있는 값이 있습니다</p>
                <p className="mt-1 text-muted-foreground">
                  {missing.map(([, l]) => l).join(", ")}. 비어 있으면 일부 양식을 발행할 수 없습니다.{" "}
                  <Link href="/corp/profile" className="font-medium text-primary underline-offset-2 hover:underline">법인정보 입력하기</Link>
                </p>
              </div>
            </CardContent>
          </Card>
        )}
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><ListChecks className="size-4 text-primary" /> 오늘 할 일</CardTitle>
            <Badge variant="muted">5주차</Badge>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">할 일과 기한 알림은 5주차에 연결됩니다.</CardContent>
        </Card>
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><CalendarClock className="size-4 text-primary" /> 기한 임박</CardTitle>
            <Badge variant="muted">5주차</Badge>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground">설비 점검·교육·인허가 기한이 여기에 모입니다.</CardContent>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle className="flex items-center gap-2"><FileText className="size-4 text-primary" /> 최근 문서</CardTitle>
            <Link href="/documents" className="text-sm text-primary hover:underline">전체 보기</Link>
          </CardHeader>
          <CardContent>
            {(recent ?? []).length === 0 ? (
              <p className="text-sm text-muted-foreground">아직 문서가 없습니다.</p>
            ) : (
              <ul className="divide-y">
                {recent!.map((d) => (
                  <li key={d.id}>
                    <Link href={`/documents/${d.id}`} className="flex items-center gap-2 py-2.5 text-sm hover:text-primary">
                      <Badge variant={STATUS_VARIANT[d.status as DocumentStatus]}>{STATUS_LABEL[d.status as DocumentStatus]}</Badge>
                      <span className="min-w-0 flex-1 truncate">{d.title}</span>
                      <span className="hidden tabular-nums text-muted-foreground sm:inline">{d.doc_no}</span>
                      <span className="tabular-nums text-muted-foreground">{formatKoDate(d.issued_on)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
