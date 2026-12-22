import 'server-only';
import type { BrandAsset, CompanyProfile, Site } from '@/lib/company';
import { buildPage } from '@/lib/doc-engine/page';
import { findMissing, renderBody, type Missing } from '@/lib/doc-engine/render';
import type { DocContext, DocInput, TemplateVersion } from '@/lib/doc-engine/types';
import type { EmployeeOption } from '@/lib/employees';
import { pickEffective } from '@/lib/effective';
import type { createClient } from '@/lib/supabase/server';

type Supabase = Awaited<ReturnType<typeof createClient>>;
export type DocStatus = 'draft' | 'issued' | 'superseded' | 'void';
export const STATUS_LABEL: Record<DocStatus, string> = { draft: '작성 중', issued: '발행', superseded: '개정됨', void: '폐기' };

export type Template = { id: string; key: string; name: string; category: string; admin_only: boolean };
type Snapshot = {
  company: Record<string, unknown>; site: Record<string, unknown>; input: DocInput; issued_on: string; doc_no: string;
  brand: { logo_file_id?: string | null; seal_file_id?: string | null; primary_color?: string };
};
export type DocumentRow = {
  id: string; title: string; status: DocStatus; doc_no: string | null; issued_on: string; input: DocInput; snapshot: Snapshot | null;
  site_id: string; template_version_id: string; revision_of_id: string | null; pdf_file_id: string | null; void_reason: string | null;
  issued_at: string | null; created_at: string; source_key: string | null;
  version: TemplateVersion & { template: Template };
};

const VERSION = 'version:template_versions!inner(id, version, title_field, required_company, fields_schema, body_html, template:document_templates!inner(id, key, name, category, admin_only))';

export async function getDocument(supabase: Supabase, id: string): Promise<DocumentRow | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await supabase.from('documents').select(`*, ${VERSION}`).eq('id', id).is('deleted_at', null).maybeSingle();
  if (error) throw new Error(`문서를 읽지 못했습니다: ${error.message}`);
  return data as unknown as DocumentRow | null;
}

/** 양식의 최신 판. */
export async function getTemplate(supabase: Supabase, key: string): Promise<(TemplateVersion & { template: Template }) | null> {
  const { data, error } = await supabase.from('template_versions')
    .select('id, version, title_field, required_company, fields_schema, body_html, template:document_templates!inner(id, key, name, category, admin_only)')
    .eq('template.key', key).eq('template.is_active', true).order('version', { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(`양식을 읽지 못했습니다: ${error.message}`);
  return data as unknown as (TemplateVersion & { template: Template }) | null;
}

export type Sources = { companies: CompanyProfile[]; brands: BrandAsset[]; sites: Site[] };

export async function getSources(supabase: Supabase): Promise<Sources> {
  const [companies, brands, sites] = await Promise.all([
    supabase.from('company_profiles').select('*').is('deleted_at', null),
    supabase.from('brand_assets').select('*').is('deleted_at', null),
    supabase.from('sites').select('*').is('deleted_at', null).order('sort'),
  ]);
  if (companies.error || brands.error || sites.error) throw new Error('회사 정보를 읽지 못했습니다.');
  return { companies: companies.data, brands: brands.data, sites: sites.data };
}

/** 저장소의 이미지를 문서에 바로 넣을 수 있는 data URL로 바꾼다. 볼 권한이 없으면 undefined. */
export async function imageData(supabase: Supabase, fileId?: string | null): Promise<string | undefined> {
  if (!fileId) return undefined;
  const { data: file } = await supabase.from('files').select('storage_bucket, storage_path, mime').eq('id', fileId).maybeSingle();
  if (!file) return undefined;
  const { data } = await supabase.storage.from(file.storage_bucket).download(file.storage_path);
  return data ? `data:${file.mime};base64,${Buffer.from(await data.arrayBuffer()).toString('base64')}` : undefined;
}

/** 증명서를 채울 직원 명단. 관리자만 읽을 수 있고, 그 외에는 빈 목록이라 직접 입력한다. */
export async function getEmployeeOptions(supabase: Supabase, version: TemplateVersion, isAdmin: boolean): Promise<EmployeeOption[]> {
  if (!isAdmin || !version.fields_schema.some((f) => f.type === 'employee')) return [];
  const [employees, secrets] = await Promise.all([
    supabase.from('employees').select('id, name, department, position, duty, hired_on, left_on').is('deleted_at', null).order('name'),
    supabase.from('employee_private').select('id, birth, address, phone'),
  ]);
  if (employees.error || secrets.error) throw new Error('직원 명단을 읽지 못했습니다.');
  const byId = new Map(secrets.data.map((s) => [s.id, s]));
  return employees.data.map(({ position, ...e }) => {
    const secret = byId.get(e.id);
    const role = [e.department, position].filter(Boolean).join(' ');
    return { ...e, birth: secret?.birth ?? null, address: secret?.address ?? '', phone: secret?.phone ?? '', relation: role ? `직원 (${role})` : '직원', team: role };
  });
}

/** 작성 화면에서 쓰는 로고들. 발행일을 바꾸면 로고도 바뀔 수 있어 모두 담는다. */
export async function getLogos(supabase: Supabase, sources: Sources) {
  const ids = [...new Set(sources.brands.map((b) => b.logo_file_id).filter((id) => id !== null))];
  return Object.fromEntries((await Promise.all(ids.map(async (id) => [id, await imageData(supabase, id)] as const))).filter((e): e is [string, string] => Boolean(e[1])));
}

/** 발행한 문서는 snapshot으로, 초안은 지금의 회사 정보로 그린다. */
export async function renderDocument(supabase: Supabase, doc: DocumentRow, fontUrl?: string): Promise<{ html: string; missing: Missing[] }> {
  const { version } = doc;
  let context: DocContext;
  let color: string | undefined;
  if (doc.snapshot) {
    const { company, site, input, issued_on, doc_no, brand } = doc.snapshot;
    const [logoUrl, sealUrl] = await Promise.all([imageData(supabase, brand.logo_file_id), imageData(supabase, brand.seal_file_id)]);
    context = { company, site, input, issued_on, doc_no, logoUrl, sealUrl };
    color = brand.primary_color;
  } else {
    const { companies, brands, sites } = await getSources(supabase);
    const brand = pickEffective(brands, doc.issued_on);
    context = {
      company: pickEffective(companies, doc.issued_on) ?? {}, site: sites.find((s) => s.id === doc.site_id) ?? {},
      input: doc.input, issued_on: doc.issued_on, doc_no: null, logoUrl: await imageData(supabase, brand?.logo_file_id),
    };
    color = brand?.primary_color;
  }
  return {
    html: buildPage(doc.doc_no ?? doc.title, renderBody(version.body_html, version.fields_schema, version.required_company, context), {
      color, fontUrl, stamp: doc.status === 'void' || doc.status === 'superseded' ? STATUS_LABEL[doc.status] : undefined,
    }),
    missing: doc.snapshot ? [] : findMissing(version.fields_schema, version.required_company, context),
  };
}
