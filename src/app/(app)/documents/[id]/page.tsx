import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { DocumentEditor } from "@/components/documents/document-editor";
import { DocumentViewer } from "@/components/documents/document-viewer";
import { DiscardDraftButton } from "@/components/documents/discard-draft";
import { STATUS_VARIANT } from "@/components/documents/document-list";
import { getCurrentUser } from "@/lib/auth";
import {
  canIssueTemplate, getContext, getDocument, getTemplate, renderIssuedHtml, STATUS_LABEL, withAssetUrls,
} from "@/lib/documents";
import { listEmployeesForPicker } from "@/lib/employees";
import { listSites } from "@/lib/sites";
import { createClient } from "@/lib/supabase/server";
import { formatKoDate, formatKoDateTime } from "@/lib/utils";

export const metadata = { title: "문서" };

export default function DocumentPage({ params }: PageProps<"/documents/[id]">) {
  return (
    <Streamed>
      <Body params={params} />
    </Streamed>
  );
}

async function Body({ params }: { params: PageProps<"/documents/[id]">["params"] }) {
  const { id } = await params;
  const user = await getCurrentUser();
  const doc = await getDocument(id);
  if (!doc) notFound();
  const tpl = await getTemplate({ id: doc.template_id }, doc.template_version_id);
  if (!tpl) notFound();
  const canIssue = await canIssueTemplate(tpl.id);

  if (doc.status === "draft") {
    const editable = doc.created_by === user.id || user.isAdmin;
    const [sites, employees] = await Promise.all([listSites(), listEmployeesForPicker()]);
    const context = await withAssetUrls(await getContext(doc.site_id, doc.issued_on), "signed");
    return (
      <>
        <PageHeader
          title={`${tpl.name} 작성${doc.revision_no ? ` · 개정 ${doc.revision_no}차` : ""}`}
          description={doc.revision_of_id ? "개정본 초안입니다. 발행하면 원본은 '개정됨'으로 바뀝니다." : "임시저장된 초안입니다."}
          actions={editable ? <DiscardDraftButton id={doc.id} /> : null}
        />
        {editable ? (
          <DocumentEditor
            template={{
              key: tpl.key, name: tpl.name, body: tpl.version.body_html, css: tpl.version.print_css,
              fields: tpl.version.fields, requiredContext: tpl.required_context,
            }}
            sites={sites.map((s) => ({ id: s.id, name: s.name, status: s.status }))}
            employees={employees}
            initial={{ documentId: doc.id, siteId: doc.site_id, issuedOn: doc.issued_on, input: doc.input, context }}
            canIssue={canIssue}
          />
        ) : (
          <Card className="p-6 text-sm text-muted-foreground">작성자만 초안을 수정할 수 있습니다.</Card>
        )}
      </>
    );
  }

  const html = await renderIssuedHtml(doc, "signed", "");
  const supabase = await createClient();
  const rootId = doc.root_document_id ?? doc.id;
  const { data: family } = await supabase
    .from("documents")
    .select("id, doc_no, status, revision_no, issued_on, issued_at")
    .or(`id.eq.${rootId},root_document_id.eq.${rootId}`)
    .is("deleted_at", null)
    .order("revision_no");
  const latestIssued = (family ?? []).filter((f) => f.status !== "draft").at(-1);
  const isLatest = latestIssued?.id === doc.id && doc.status === "issued";
  const snap = doc.snapshot!;

  return (
    <>
      <PageHeader
        title={doc.title || tpl.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <Badge variant={STATUS_VARIANT[doc.status]}>{STATUS_LABEL[doc.status]}</Badge>
            <span className="tabular-nums">{doc.doc_no}</span>
            <span>· {tpl.name}</span>
          </span>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
        <DocumentViewer
          id={doc.id}
          html={html}
          title={doc.title || tpl.name}
          canRevise={canIssue}
          canVoid={user.isAdmin}
          isLatest={isLatest}
        />
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>발행 정보</CardTitle></CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[5rem_1fr] gap-y-2 text-sm">
                <dt className="text-muted-foreground">발행일</dt><dd>{formatKoDate(doc.issued_on)}</dd>
                <dt className="text-muted-foreground">발행자</dt><dd>{snap.issuer?.name}</dd>
                <dt className="text-muted-foreground">발행 시각</dt><dd>{formatKoDateTime(doc.issued_at)}</dd>
                <dt className="text-muted-foreground">사업장</dt><dd>{String(snap.site?.name ?? "")}</dd>
                <dt className="text-muted-foreground">상호</dt><dd>{String(snap.company?.legal_name ?? "")}</dd>
                <dt className="text-muted-foreground">양식</dt><dd>{tpl.name} v{snap.template?.version}</dd>
                {doc.void_reason && (<><dt className="text-muted-foreground">폐기 사유</dt><dd>{doc.void_reason}</dd></>)}
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">이 문서는 발행 시점의 값으로 고정되어 있어 회사정보가 바뀌어도 달라지지 않습니다.</p>
            </CardContent>
          </Card>
          {(family?.length ?? 0) > 1 && (
            <Card>
              <CardHeader><CardTitle>개정 이력</CardTitle></CardHeader>
              <CardContent>
                <ol className="space-y-2 text-sm">
                  {family!.map((f) => (
                    <li key={f.id}>
                      <Link href={`/documents/${f.id}`} className={f.id === doc.id ? "font-semibold text-primary" : "hover:underline"}>
                        {f.revision_no === 0 ? "원본" : `개정 ${f.revision_no}차`} · {f.doc_no ?? "작성중"}
                      </Link>{" "}
                      <span className="text-xs text-muted-foreground">{STATUS_LABEL[f.status as keyof typeof STATUS_LABEL]}</span>
                    </li>
                  ))}
                </ol>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </>
  );
}
