import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, Lock } from "lucide-react";
import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { DocumentEditor } from "@/components/documents/document-editor";
import { getCurrentUser } from "@/lib/auth";
import { canIssueTemplate, getContext, getTemplate, listTemplates, withAssetUrls } from "@/lib/documents";
import { listEmployeesForPicker } from "@/lib/employees";
import { getSelectedSite, listSites } from "@/lib/sites";
import { defaultInput } from "@/lib/doc-engine/fields";
import { todaySeoul } from "@/lib/utils";

export const metadata = { title: "새 문서" };

export default function NewDocumentPage({ searchParams }: PageProps<"/documents/new">) {
  return (
    <Streamed>
      <Body searchParams={searchParams} />
    </Streamed>
  );
}

async function Body({ searchParams }: { searchParams: PageProps<"/documents/new">["searchParams"] }) {
  await getCurrentUser();
  const sp = await searchParams;
  const key = Array.isArray(sp.template) ? sp.template[0] : sp.template;
  if (!key) return <TemplatePicker />;

  const tpl = await getTemplate({ key });
  if (!tpl) notFound();
  if (tpl.status !== "ready") {
    return (
      <>
        <PageHeader title={tpl.name} />
        <Card className="p-6 text-sm text-muted-foreground">이 양식은 준비중입니다. {tpl.description}</Card>
      </>
    );
  }
  const [sites, selected, employees, canIssue] = await Promise.all([
    listSites(), getSelectedSite(), listEmployeesForPicker(), canIssueTemplate(tpl.id),
  ]);
  const siteId = selected?.id ?? sites[0].id;
  const issuedOn = todaySeoul();
  const context = await withAssetUrls(await getContext(siteId, issuedOn), "signed");

  return (
    <>
      <PageHeader title={`${tpl.name} 작성`} description="사업장과 발행일을 고르면 그날 기준 회사정보가 자동으로 들어갑니다." />
      <DocumentEditor
        template={{
          key: tpl.key, name: tpl.name, body: tpl.version.body_html, css: tpl.version.print_css,
          fields: tpl.version.fields, requiredContext: tpl.required_context,
        }}
        sites={sites.map((s) => ({ id: s.id, name: s.name, status: s.status }))}
        employees={employees}
        initial={{ siteId, issuedOn, input: defaultInput(tpl.version.fields), context }}
        canIssue={canIssue}
      />
    </>
  );
}

async function TemplatePicker() {
  const templates = await listTemplates();
  return (
    <>
      <PageHeader title="새 문서" description="양식을 고르세요. 회사정보는 자동으로 채워집니다." />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {templates.map((t) => {
          const ready = t.status === "ready";
          const inner = (
            <Card className={ready ? "h-full p-5 transition-shadow hover:shadow-md" : "h-full p-5 opacity-60"}>
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-secondary text-primary">
                  {t.sensitive_area ? <Lock className="size-5" /> : <FileText className="size-5" />}
                </span>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{t.name}</p>
                    {!ready && <Badge variant="muted">준비중</Badge>}
                  </div>
                  <p className="mt-0.5 text-xs text-muted-foreground">{t.category}</p>
                  <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{t.description}</p>
                </div>
              </div>
            </Card>
          );
          return ready ? (
            <Link key={t.key} href={`/documents/new?template=${t.key}`}>{inner}</Link>
          ) : (
            <div key={t.key} aria-disabled>{inner}</div>
          );
        })}
      </div>
    </>
  );
}
