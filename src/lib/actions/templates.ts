"use server";

import { revalidatePath } from "next/cache";
import { assertAdmin, ForbiddenError } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { fieldsSchema } from "@/lib/doc-engine/fields";
import { sanitizeTemplateHtml, validateTemplatePaths } from "@/lib/doc-engine/context";

export type TemplateSaveResult = { ok: true; version: number } | { ok: false; errors: string[] };

/** 양식 수정 = 새 버전 게시. 기존 버전과 그 버전으로 발행한 문서는 그대로 남는다. */
export async function publishTemplateVersion(templateId: string, body: string, fieldsJson: string, css: string): Promise<TemplateSaveResult> {
  try {
    await assertAdmin();
  } catch (e) {
    return { ok: false, errors: [e instanceof ForbiddenError ? e.message : "권한이 없습니다."] };
  }
  let fields;
  try {
    fields = fieldsSchema.parse(JSON.parse(fieldsJson));
  } catch (e) {
    return { ok: false, errors: [`입력 항목(JSON) 오류: ${e instanceof Error ? e.message.slice(0, 300) : String(e)}`] };
  }
  const keys = fields.map((f) => f.key);
  if (new Set(keys).size !== keys.length) return { ok: false, errors: ["입력 항목 key 가 중복됩니다."] };
  const clean = sanitizeTemplateHtml(body);
  const errors = validateTemplatePaths(clean, keys);
  if (errors.length) return { ok: false, errors };

  const supabase = await createClient();
  const { error } = await supabase.rpc("publish_template_version", {
    p_template_id: templateId, p_body_html: clean, p_fields_schema: fields, p_print_css: css.replace(/<\/?style/gi, ""),
  });
  if (error) return { ok: false, errors: [error.message] };
  const { data } = await supabase.from("template_versions").select("version").eq("template_id", templateId).order("version", { ascending: false }).limit(1).single();
  revalidatePath("/settings/templates", "layout");
  revalidatePath("/documents", "layout");
  return { ok: true, version: data?.version ?? 0 };
}

export async function setTemplateStatus(templateId: string, status: "ready" | "soon") {
  await assertAdmin();
  const supabase = await createClient();
  const { error } = await supabase.from("document_templates").update({ status }).eq("id", templateId);
  if (error) return { ok: false as const, error: error.message };
  revalidatePath("/settings/templates", "layout");
  revalidatePath("/documents", "layout");
  return { ok: true as const };
}
