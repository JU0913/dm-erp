import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { buildDocumentHtml } from "@/lib/doc-engine/document";
import { parseFields, type Field } from "@/lib/doc-engine/fields";
import { htmlToPdf, PDF_FONT_BASE } from "@/lib/doc-engine/pdf";

export type DocumentStatus = "draft" | "issued" | "superseded" | "void";

export const STATUS_LABEL: Record<DocumentStatus, string> = {
  draft: "작성중",
  issued: "발행",
  superseded: "개정됨",
  void: "폐기",
};

export interface TemplateInfo {
  id: string;
  key: string;
  name: string;
  category: string;
  status: "ready" | "soon";
  sensitive_area: string | null;
  issue_roles: string[];
  required_context: string[];
  description: string | null;
  sort: number;
  version: { id: string; version: number; body_html: string; print_css: string; fields: Field[] };
}

export interface DocumentRow {
  id: string;
  site_id: string;
  template_id: string;
  template_version_id: string;
  doc_no: string | null;
  title: string | null;
  issued_on: string;
  status: DocumentStatus;
  input: Record<string, unknown>;
  snapshot: Snapshot | null;
  pdf_file_id: string | null;
  revision_of_id: string | null;
  root_document_id: string | null;
  revision_no: number;
  subject_employee_id: string | null;
  issued_at: string | null;
  void_reason: string | null;
  created_by: string | null;
  created_at: string;
}

export interface DocContext {
  company: Record<string, unknown>;
  brand: { logo_file_id?: string | null; seal_file_id?: string | null; primary_color?: string; logo_url?: string; seal_url?: string };
  bank: Record<string, unknown>;
  site: Record<string, unknown>;
  on: string;
}

export interface Snapshot extends DocContext {
  input: Record<string, unknown>;
  template: { id: string; key: string; name: string; version_id: string; version: number };
  doc: { no: string; issued_on: string; revision_no: number; title: string | null };
  issuer: { user_id: string; name: string };
  issued_at: string;
}

const TEMPLATE_SELECT =
  "id, key, name, category, status, sensitive_area, issue_roles, required_context, description, sort, template_versions(id, version, body_html, print_css, fields_schema, published_at, deleted_at)";

type TemplateRow = Omit<TemplateInfo, "version"> & {
  template_versions: { id: string; version: number; body_html: string; print_css: string; fields_schema: unknown; published_at: string | null; deleted_at: string | null }[];
};

function toTemplateInfo(row: TemplateRow, versionId?: string): TemplateInfo | null {
  const versions = row.template_versions
    .filter((v) => v.published_at && !v.deleted_at)
    .sort((a, b) => b.version - a.version);
  const v = versionId ? row.template_versions.find((x) => x.id === versionId) : versions[0];
  if (!v) return null;
  const { template_versions: _ignored, ...rest } = row;
  void _ignored;
  return { ...rest, version: { id: v.id, version: v.version, body_html: v.body_html, print_css: v.print_css, fields: parseFields(v.fields_schema) } };
}

export async function listTemplates(): Promise<TemplateInfo[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("document_templates").select(TEMPLATE_SELECT).is("deleted_at", null).order("sort");
  if (error) throw error;
  return (data as unknown as TemplateRow[]).map((r) => toTemplateInfo(r)).filter((t): t is TemplateInfo => !!t);
}

export async function getTemplate(by: { key?: string; id?: string }, versionId?: string): Promise<TemplateInfo | null> {
  const supabase = await createClient();
  let q = supabase.from("document_templates").select(TEMPLATE_SELECT).is("deleted_at", null);
  q = by.key ? q.eq("key", by.key) : q.eq("id", by.id!);
  const { data, error } = await q.maybeSingle();
  if (error) throw error;
  return data ? toTemplateInfo(data as unknown as TemplateRow, versionId) : null;
}

export async function getDocument(id: string): Promise<DocumentRow | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.from("documents").select("*").eq("id", id).maybeSingle();
  if (error) {
    if (error.code === "22P02") return null; // 잘못된 uuid
    throw error;
  }
  return data as DocumentRow | null;
}

export async function canIssueTemplate(templateId: string): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("can_issue_template", { p_template_id: templateId });
  return data === true;
}

/** 발행일 기준 회사·사업장 컨텍스트 (DB 함수 하나로 계산: 미리보기와 발행이 같은 값을 쓴다) */
export async function getContext(siteId: string, issuedOn: string): Promise<DocContext> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("document_context", { p_site_id: siteId, p_on: issuedOn });
  if (error) throw error;
  return data as DocContext;
}

type AssetMode = "signed" | "data";

/** 로고·직인 파일 id 를 표시용 URL 로 바꾼다. 브라우저용은 서명 URL, PDF 용은 data URL. */
export async function withAssetUrls<T extends { brand: DocContext["brand"] }>(ctx: T, mode: AssetMode): Promise<T> {
  const ids = [ctx.brand?.logo_file_id, ctx.brand?.seal_file_id].filter((x): x is string => !!x);
  if (ids.length === 0) return ctx;
  const admin = createAdminClient();
  const { data: files } = await admin.from("files").select("id, bucket, path, mime").in("id", ids);
  const urlFor = async (id?: string | null) => {
    const f = files?.find((x) => x.id === id);
    if (!f) return undefined;
    if (mode === "signed") {
      const { data } = await admin.storage.from(f.bucket).createSignedUrl(f.path, 60 * 30);
      return data?.signedUrl;
    }
    const { data } = await admin.storage.from(f.bucket).download(f.path);
    if (!data) return undefined;
    return `data:${f.mime};base64,${Buffer.from(await data.arrayBuffer()).toString("base64")}`;
  };
  const [logo_url, seal_url] = await Promise.all([urlFor(ctx.brand.logo_file_id), urlFor(ctx.brand.seal_file_id)]);
  return { ...ctx, brand: { ...ctx.brand, logo_url, seal_url } };
}

/** 발행 문서 HTML: snapshot 과 발행 당시 양식 버전만 쓴다 (현재 회사정보는 보지 않는다). */
export async function renderIssuedHtml(doc: DocumentRow, mode: AssetMode, fontBase: string): Promise<string> {
  if (!doc.snapshot) throw new Error("발행되지 않은 문서입니다.");
  const tpl = await getTemplate({ id: doc.template_id }, doc.template_version_id);
  if (!tpl) throw new Error("양식을 찾을 수 없습니다.");
  const ctx = await withAssetUrls(doc.snapshot, mode);
  return buildDocumentHtml({
    body: tpl.version.body_html,
    css: tpl.version.print_css,
    ctx: ctx as unknown as Record<string, unknown>,
    fontBase,
    stamp: doc.status === "void" ? "void" : doc.status === "superseded" ? "superseded" : null,
  });
}

/** 발행 PDF 를 만들어 저장하고 문서에 연결한다 (서비스 키: documents 버킷은 사용자 직접 접근 불가). */
export async function generateAndStorePdf(doc: DocumentRow): Promise<Buffer> {
  const html = await renderIssuedHtml(doc, "data", PDF_FONT_BASE);
  const pdf = await htmlToPdf(html);
  const admin = createAdminClient();
  const year = doc.issued_on.slice(0, 4);
  const filePath = `${year}/${doc.id}${doc.status === "issued" ? "" : `-${doc.status}`}.pdf`;
  const up = await admin.storage.from("documents").upload(filePath, pdf, { contentType: "application/pdf", upsert: true });
  if (up.error) throw up.error;
  if (doc.status === "issued" && !doc.pdf_file_id) {
    const { data: file, error } = await admin
      .from("files")
      .upsert(
        {
          bucket: "documents",
          path: filePath,
          mime: "application/pdf",
          size: pdf.length,
          sha256: createHash("sha256").update(pdf).digest("hex"),
          original_name: `${doc.doc_no}.pdf`,
          site_id: doc.site_id,
        },
        { onConflict: "bucket,path" },
      )
      .select("id")
      .single();
    if (error) throw error;
    const link = await admin.from("documents").update({ pdf_file_id: file.id }).eq("id", doc.id).is("pdf_file_id", null);
    if (link.error) throw link.error;
  }
  return pdf;
}

/** 저장된 PDF 를 읽는다. 없으면(생성 실패, 개정·폐기 표시) snapshot 으로 다시 만든다. */
export async function loadPdf(doc: DocumentRow): Promise<Buffer> {
  if (doc.pdf_file_id && doc.status === "issued") {
    const admin = createAdminClient();
    const { data: f } = await admin.from("files").select("bucket, path").eq("id", doc.pdf_file_id).single();
    if (f) {
      const { data } = await admin.storage.from(f.bucket).download(f.path);
      if (data) return Buffer.from(await data.arrayBuffer());
    }
  }
  return generateAndStorePdf(doc);
}

export function pdfFileName(doc: DocumentRow) {
  const base = `${doc.doc_no ?? "초안"}${doc.title ? `_${doc.title}` : ""}`.replace(/[\\/:*?"<>|]/g, "_");
  return `${base}.pdf`;
}
