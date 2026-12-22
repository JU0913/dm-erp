"use server";

import { createHash, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { assertAdmin, ForbiddenError } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type FormState = { ok?: boolean; error?: string; message?: string } | null;

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "날짜를 입력하세요.");
const opt = z.string().trim().max(500).transform((v) => (v === "" ? null : v));

const profileSchema = z.object({
  legal_name: z.string().trim().min(1, "법인명을 입력하세요.").max(200),
  trade_name: opt,
  english_name: opt,
  corp_type: opt,
  biz_no: opt.refine((v) => v === null || /^\d{3}-?\d{2}-?\d{5}$/.test(v), "사업자등록번호는 000-00-00000 형식입니다."),
  corp_reg_no: opt.refine((v) => v === null || /^\d{6}-?\d{7}$/.test(v), "법인등록번호는 000000-0000000 형식입니다."),
  ceo_name: opt,
  biz_type: opt,
  biz_item: opt,
  capital: z.string().trim().transform((v) => (v === "" ? null : Number(v.replace(/[,원\s]/g, "")))).refine((v) => v === null || Number.isFinite(v), "자본금은 숫자로 입력하세요."),
  founded_on: z.string().transform((v) => (v === "" ? null : v)),
  phone: opt,
  fax: opt,
  email: opt,
  hq_address: opt,
  note: opt,
  effective_from: date,
});

function err(e: unknown): FormState {
  if (e instanceof ForbiddenError) return { error: e.message };
  if (e instanceof z.ZodError) return { error: e.issues[0]?.message ?? "입력값을 확인하세요." };
  const m = (e as { message?: string; code?: string })?.message ?? String(e);
  if ((e as { code?: string })?.code === "23505") return { error: "같은 시행일의 행이 이미 있습니다. 다른 날짜를 고르거나 기존 행을 정정하세요." };
  if (/row-level security|42501/.test(m)) return { error: "권한이 없습니다." };
  return { error: m };
}

function formObject(fd: FormData) {
  return Object.fromEntries([...fd.entries()].filter(([, v]) => typeof v === "string")) as Record<string, string>;
}

function done(message: string): FormState {
  revalidatePath("/corp", "layout");
  revalidatePath("/documents", "layout");
  return { ok: true, message };
}

/** 회사정보 변경: 시행일을 붙여 새 행을 추가한다 (기존 행은 그대로 = 이력) */
export async function addCompanyProfile(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await assertAdmin();
    const v = profileSchema.parse(formObject(fd));
    const supabase = await createClient();
    const { error } = await supabase.from("company_profiles").insert(v);
    if (error) throw error;
    return done(`${v.effective_from}부터 적용되는 회사정보를 등록했습니다.`);
  } catch (e) {
    return err(e);
  }
}

/** 오류 정정: 같은 행을 고친다. 이미 발행한 문서는 snapshot 이라 바뀌지 않는다. 변경은 감사 기록에 남는다. */
export async function correctCompanyProfile(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await assertAdmin();
    const id = z.string().uuid().parse(fd.get("id"));
    const v = profileSchema.parse(formObject(fd));
    const supabase = await createClient();
    const { error } = await supabase.from("company_profiles").update(v).eq("id", id);
    if (error) throw error;
    return done("정정했습니다. 이미 발행한 문서는 바뀌지 않습니다.");
  } catch (e) {
    return err(e);
  }
}

const bankSchema = z.object({
  purpose: z.string().trim().min(1).max(50),
  bank_name: z.string().trim().min(1, "은행을 입력하세요."),
  account_no: z.string().trim().regex(/^[\d-]{6,30}$/, "계좌번호는 숫자와 - 만 입력하세요."),
  holder: z.string().trim().min(1, "예금주를 입력하세요."),
  effective_from: date,
});

export async function addBankAccount(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await assertAdmin();
    const v = bankSchema.parse(formObject(fd));
    const supabase = await createClient();
    const { error } = await supabase.from("bank_accounts").insert({ ...v, is_default: true });
    if (error) throw error;
    return done(`${v.effective_from}부터 쓰는 계좌를 등록했습니다.`);
  } catch (e) {
    return err(e);
  }
}

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/svg+xml", "image/webp"];

async function uploadBrandFile(file: File, kind: "logo" | "seal") {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("PNG, JPG, SVG, WEBP 이미지만 올릴 수 있습니다.");
  if (file.size > 5 * 1024 * 1024) throw new Error("이미지는 5MB 이하만 올릴 수 있습니다.");
  const supabase = await createClient();
  const buf = Buffer.from(await file.arrayBuffer());
  const ext = file.type === "image/svg+xml" ? "svg" : file.type.split("/")[1].replace("jpeg", "jpg");
  const path = `${kind}/${randomUUID()}.${ext}`;
  const up = await supabase.storage.from("brand").upload(path, buf, { contentType: file.type });
  if (up.error) throw up.error;
  const { data, error } = await supabase
    .from("files")
    .insert({ bucket: "brand", path, mime: file.type, size: file.size, sha256: createHash("sha256").update(buf).digest("hex"), original_name: file.name })
    .select("id")
    .single();
  if (error) throw error;
  return data.id as string;
}

/** 로고·직인·색 변경: 새 시행일 행. 비워 둔 항목은 현재 값을 이어받는다. */
export async function addBrandAsset(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await assertAdmin();
    const effective_from = date.parse(fd.get("effective_from"));
    const color = String(fd.get("primary_color") ?? "#F97316");
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) throw new Error("색은 #RRGGBB 형식입니다.");
    const supabase = await createClient();
    const { data: current } = await supabase
      .from("brand_assets")
      .select("logo_file_id, seal_file_id")
      .is("deleted_at", null)
      .lte("effective_from", effective_from)
      .order("effective_from", { ascending: false })
      .limit(1)
      .maybeSingle();
    const logo = fd.get("logo");
    const seal = fd.get("seal");
    const logo_file_id = logo instanceof File && logo.size > 0 ? await uploadBrandFile(logo, "logo") : (fd.get("remove_logo") ? null : current?.logo_file_id ?? null);
    const seal_file_id = seal instanceof File && seal.size > 0 ? await uploadBrandFile(seal, "seal") : (fd.get("remove_seal") ? null : current?.seal_file_id ?? null);
    const { error } = await supabase.from("brand_assets").insert({
      effective_from, primary_color: color, logo_file_id, seal_file_id, note: (fd.get("note") as string) || null,
    });
    if (error) throw error;
    return done(`${effective_from}부터 적용되는 로고·직인을 등록했습니다.`);
  } catch (e) {
    return err(e);
  }
}

const siteSchema = z.object({
  name: z.string().trim().min(1, "사업장 이름을 입력하세요.").max(100),
  kind: z.string().trim().min(1).max(30),
  address: opt,
  address_detail: opt,
  phone: opt,
  status: z.enum(["이전", "운영", "예정"]),
  opened_on: z.string().transform((v) => (v === "" ? null : v)),
  closed_on: z.string().transform((v) => (v === "" ? null : v)),
  note: opt,
  sort: z.coerce.number().int().min(0).max(999),
});

export async function saveSite(_: FormState, fd: FormData): Promise<FormState> {
  try {
    await assertAdmin();
    const id = fd.get("id") ? z.string().uuid().parse(fd.get("id")) : null;
    const v = siteSchema.parse(formObject(fd));
    const supabase = await createClient();
    const { error } = id ? await supabase.from("sites").update(v).eq("id", id) : await supabase.from("sites").insert(v);
    if (error) throw error;
    revalidatePath("/", "layout");
    return { ok: true, message: id ? "사업장을 수정했습니다." : "사업장을 추가했습니다." };
  } catch (e) {
    return err(e);
  }
}

export async function removeSite(id: string): Promise<FormState> {
  try {
    await assertAdmin();
    const supabase = await createClient();
    const { count } = await supabase.from("documents").select("id", { count: "exact", head: true }).eq("site_id", id);
    if ((count ?? 0) > 0) return { error: "이 사업장으로 작성한 문서가 있어 삭제할 수 없습니다. 상태를 '이전'으로 바꾸세요." };
    const { error } = await supabase.from("sites").update({ deleted_at: new Date().toISOString() }).eq("id", id);
    if (error) throw error;
    revalidatePath("/", "layout");
    return { ok: true, message: "사업장을 삭제했습니다." };
  } catch (e) {
    return err(e);
  }
}
