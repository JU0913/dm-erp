import Link from "next/link";
import { Lock } from "lucide-react";
import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { requireAdmin } from "@/lib/auth";
import { listTemplates } from "@/lib/documents";

export const metadata = { title: "양식 관리" };

export default function TemplatesPage() {
  return (
    <>
      <PageHeader title="양식 관리" description="양식을 고치면 새 버전이 생깁니다. 이미 발행한 문서는 발행 당시 버전으로 남습니다." />
      <Streamed><Body /></Streamed>
    </>
  );
}

async function Body() {
  await requireAdmin();
  const templates = await listTemplates();
  return (
    <Card className="divide-y overflow-hidden">
      {templates.map((t) => (
        <Link key={t.id} href={`/settings/templates/${t.key}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-muted/40">
          <span className="w-6 text-right text-xs tabular-nums text-muted-foreground">{t.sort}</span>
          <span className="flex-1 font-medium">{t.name} {t.sensitive_area && <Lock className="inline size-3.5 text-muted-foreground" />}</span>
          <span className="text-xs text-muted-foreground">{t.category}</span>
          <span className="text-xs tabular-nums text-muted-foreground">v{t.version.version}</span>
          {t.status === "ready" ? <Badge variant="success">사용 가능</Badge> : <Badge variant="muted">준비중(뼈대)</Badge>}
        </Link>
      ))}
    </Card>
  );
}
