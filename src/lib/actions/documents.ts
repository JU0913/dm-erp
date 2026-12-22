"use server";

import { revalidatePath } from "next/cache";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import {
  generateAndStorePdf, getContext, getDocument, getTemplate, withAssetUrls, type DocContext,
} from "@/lib/documents";
import { normalizeInput, subjectEmployeeId, titleFrom, type DocInput } from "@/lib/doc-engine/fields";
import { labelForPath } from "@/lib/doc-engine/context";

export type ActionResult<T = undefined> = { ok: true; data: T } | { ok: false; error: string; missing?: string[] };

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function fail(error: string, missing?: string[]): { ok: false; error: string; missing?: string[] } {
  return { ok: false, error, missing };
}

function dbMessage(e: { message?: string; code?: string } | null | undefined): string {
  const msg = e?.message ?? "알 수 없는 오류";
  if (e?.code === "42501" || /row-level security/.test(msg)) return "권한이 없습니다.";
  return msg;
}

/** 미리보기용 컨텍스트 (사업장·발행일을 바꿀 때마다 호출) */
export async function previewContext(siteId: string, issuedOn: string): Promise<ActionResult<DocContext>> {
  await getCurrentUser();
  if (!DATE_RE.test(issuedOn)) return fail("발행일 형식이 올바르지 않습니다.");
  try {
    const ctx = await getContext(siteId, issuedOn);
    return { ok: true, data: await withAssetUrls(ctx, "signed") };
  } catch (e) {
    return fail(dbMessage(e as { message?: string }));
  }
}

export interface DraftPayload {
  documentId?: string;
  templateKey: string;
  siteId: string;
  issuedOn: string;
  input: DocInput;
}

/** 초안 저장 (새로 만들거나 고친다). 발행 전까지만 수정 가능. */
export async function saveDraft(p: DraftPayload): Promise<ActionResult<{ id: string }>> {
  await getCurrentUser();
  if (!DATE_RE.test(p.issuedOn)) return fail("발행일을 입력하세요.");
  const supabase = await createClient();

  let versionId: string | undefined;
  if (p.documentId) {
    const existing = await getDocument(p.documentId);
    if (!existing || existing.status !== "draft") return fail("수정할 수 없는 문서입니다.");
    versionId = existing.template_version_id;
  }
  const tpl = await getTemplate({ key: p.templateKey }, versionId);
  if (!tpl) return fail("양식을 찾을 수 없습니다.");
  if (tpl.status !== "ready") return fail("준비중인 양식입니다.");

  const fields = tpl.version.fields;
  const { input } = normalizeInput(fields, p.input);
  const row = {
    site_id: p.siteId,
    issued_on: p.issuedOn,
    input,
    title: titleFrom(fields, input, tpl.name),
    subject_employee_id: subjectEmployeeId(fields, input),
  };

  if (p.documentId) {
    const { error } = await supabase.from("documents").update(row).eq("id", p.documentId).eq("status", "draft");
    if (error) return fail(dbMessage(error));
    revalidatePath("/documents");
    return { ok: true, data: { id: p.documentId } };
  }
  const { data, error } = await supabase
    .from("documents")
    .insert({ ...row, template_id: tpl.id, template_version_id: tpl.version.id })
    .select("id")
    .single();
  if (error) return fail(dbMessage(error));
  revalidatePath("/documents");
  return { ok: true, data: { id: data.id } };
}

/** 저장 후 발행: 번호 부여·snapshot 고정은 DB 함수가 한 트랜잭션으로 처리, 그다음 PDF 저장 */
export async function saveAndIssue(p: DraftPayload): Promise<ActionResult<{ id: string; docNo: string; pdfError?: string }>> {
  const saved = await saveDraft(p);
  if (!saved.ok) return saved;
  return issue(saved.data.id);
}

export async function issue(documentId: string): Promise<ActionResult<{ id: string; docNo: string; pdfError?: string }>> {
  await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("issue_document", { p_document_id: documentId });
  if (error) {
    const m = error.message.match(/MISSING_FIELDS:(.+)$/);
    if (m) {
      const draft = await getDocument(documentId);
      const tpl = draft ? await getTemplate({ id: draft.template_id }, draft.template_version_id) : null;
      const labels = m[1].split(",").map((path) => {
        const field = path.startsWith("input.") ? tpl?.version.fields.find((f) => `input.${f.key}` === path) : undefined;
        return field ? field.label : `${labelForPath(path)} (회사정보)`;
      });
      return fail("발행에 필요한 값이 비어 있습니다.", labels);
    }
    return fail(dbMessage(error));
  }
  const doc = await getDocument(documentId);
  let pdfError: string | undefined;
  if (doc) {
    try {
      await generateAndStorePdf(doc);
    } catch (e) {
      // 발행은 이미 끝났다. PDF 는 다운로드할 때 다시 만든다.
      pdfError = e instanceof Error ? e.message : String(e);
      console.error("PDF 생성 실패", documentId, e);
    }
  }
  revalidatePath("/documents");
  revalidatePath(`/documents/${documentId}`);
  return { ok: true, data: { id: documentId, docNo: (data as { doc_no: string }).doc_no, pdfError } };
}

export async function createRevision(documentId: string): Promise<ActionResult<{ id: string }>> {
  await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_revision", { p_document_id: documentId });
  if (error) return fail(dbMessage(error));
  revalidatePath("/documents");
  return { ok: true, data: { id: data as string } };
}

export async function voidDocument(documentId: string, reason: string): Promise<ActionResult> {
  const user = await getCurrentUser();
  if (!user.isAdmin) return fail("관리자만 폐기할 수 있습니다.");
  const supabase = await createClient();
  const { error } = await supabase.rpc("void_document", { p_document_id: documentId, p_reason: reason });
  if (error) return fail(dbMessage(error));
  revalidatePath("/documents");
  revalidatePath(`/documents/${documentId}`);
  return { ok: true, data: undefined };
}

/** 초안 삭제 (soft delete) */
export async function discardDraft(documentId: string): Promise<ActionResult> {
  await getCurrentUser();
  const supabase = await createClient();
  const { error } = await supabase
    .from("documents")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", documentId)
    .eq("status", "draft");
  if (error) return fail(dbMessage(error));
  revalidatePath("/documents");
  return { ok: true, data: undefined };
}
