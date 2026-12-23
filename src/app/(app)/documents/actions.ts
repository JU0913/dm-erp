'use server';

import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { fail, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { COMPANY_FIELDS, isDate } from '@/lib/company';
import { readInput } from '@/lib/doc-engine/input';
import { htmlToPdf, pdfFontUrl } from '@/lib/doc-engine/pdf';
import { getDocument, getTemplate, renderDocument } from '@/lib/documents';
import { parseNoticeKey } from '@/lib/notices';
import { createClient } from '@/lib/supabase/server';
import { confirmMonth } from '@/lib/tasks';
import { keySession } from '@/lib/training';

const ADMIN_ONLY = '관리자만 할 수 있습니다.';

export async function saveDraft(_prev: ActionState, form: FormData): Promise<ActionState> {
  const user = await requireUser();
  const supabase = await createClient();
  const id = String(form.get('id') ?? '');
  const existing = id ? await getDocument(supabase, id) : null;
  if (id && existing?.status !== 'draft') return fail('작성 중인 문서만 고칠 수 있습니다.');
  const version = existing?.version ?? (await getTemplate(supabase, String(form.get('template'))));
  if (!version) return fail('양식을 찾지 못했습니다.');

  const issued_on = String(form.get('issued_on') ?? '');
  const site_id = String(form.get('site_id') ?? '');
  if (!isDate(issued_on)) return fail('발행일을 입력해 주세요.');
  if (!site_id) return fail('사업장을 골라 주세요.');

  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get('input')));
  } catch {
    return fail(SAVE_FAILED);
  }
  const { input, error: invalid } = readInput(version.fields_schema, (raw ?? {}) as Record<string, unknown>);
  if (invalid) return fail(invalid);

  const subject = input[version.title_field];
  const values = { issued_on, site_id, input, title: `${version.template.name}${subject ? ` · ${subject}` : ''}`.slice(0, 250) };
  const key = String(form.get('source_key') ?? '');
  const source_key = user.role === 'admin' && (parseNoticeKey(key)?.reply === false || confirmMonth(key) || keySession(key)) ? key : null;
  const { data, error } = existing
    ? await supabase.from('documents').update(values).eq('id', id).select('id')
    : await supabase.from('documents').insert({ ...values, template_version_id: version.id, source_key }).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath('/documents');
  redirect(`/documents?id=${data[0].id}`);
}

/** PDF를 만들어 보관한다. 발행과 따로 두어, PDF에 실패해도 발행한 번호와 내용은 유지되고 다시 만들 수 있다. */
async function storePdf(id: string): Promise<boolean> {
  try {
    const supabase = await createClient();
    const doc = await getDocument(supabase, id);
    if (!doc?.snapshot || doc.pdf_file_id) return Boolean(doc?.pdf_file_id);
    const pdf = await htmlToPdf((await renderDocument(supabase, doc, await pdfFontUrl())).html);
    const storage_path = `${id}/${randomUUID()}.pdf`;
    const uploaded = await supabase.storage.from('documents').upload(storage_path, pdf, { contentType: 'application/pdf' });
    if (uploaded.error) throw uploaded.error;
    const file = await supabase.from('files').insert({
      storage_bucket: 'documents', storage_path, mime: 'application/pdf', size: pdf.length, sha256: createHash('sha256').update(pdf).digest('hex'),
    }).select('id').single();
    if (file.error) throw file.error;
    const linked = await supabase.from('documents').update({ pdf_file_id: file.data.id }).eq('id', id).is('pdf_file_id', null);
    if (linked.error) throw linked.error;
    return true;
  } catch (error) {
    console.error('PDF 생성 실패', id, error);
    return false;
  }
}

export async function issueDocument(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(ADMIN_ONLY);
  const id = String(form.get('id'));
  const supabase = await createClient();
  const { error } = await supabase.rpc('issue_document', { doc_id: id });
  if (error) {
    if (error.message.includes('missing_company')) {
      return fail(`법인정보의 ${COMPANY_FIELDS.find((f) => f.key === error.details)?.label ?? '필수 항목'}이(가) 비어 있어 발행할 수 없습니다.`);
    }
    if (error.message.includes('missing_input')) return fail(`${error.details}을(를) 입력해야 발행할 수 있습니다.`);
    if (error.message.includes('parent_not_issued')) return fail('원본이 이미 개정되었거나 폐기되어 발행할 수 없습니다.');
    return fail('발행하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.');
  }
  await storePdf(id);
  revalidatePath('/documents');
  redirect(`/documents?id=${id}`);
}

export async function createPdf(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(ADMIN_ONLY);
  if (!(await storePdf(String(form.get('id'))))) return fail('PDF를 만들지 못했습니다. Edge나 Chrome이 설치되어 있는지 확인해 주세요.');
  revalidatePath('/documents');
  return { ok: true, message: 'PDF를 만들었습니다.' };
}

export async function reviseDocument(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(ADMIN_ONLY);
  const supabase = await createClient();
  const original = await getDocument(supabase, String(form.get('id')));
  if (original?.status !== 'issued') return fail('발행 상태인 문서만 개정할 수 있습니다.');
  const { data: open } = await supabase.from('documents').select('id').eq('revision_of_id', original.id).eq('status', 'draft').is('deleted_at', null).limit(1);
  if (open?.length) redirect(`/documents/${open[0].id}/edit`);
  const { site_id, title, issued_on, input, template_version_id, source_key } = original;
  const { data, error } = await supabase.from('documents')
    .insert({ site_id, title, issued_on, input, template_version_id, source_key, revision_of_id: original.id }).select('id').single();
  if (error) return fail(SAVE_FAILED);
  revalidatePath('/documents');
  redirect(`/documents/${data.id}/edit`);
}

export async function voidDocument(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(ADMIN_ONLY);
  const reason = String(form.get('reason') ?? '').trim();
  if (!reason) return fail('폐기 사유를 입력해 주세요.');
  const id = String(form.get('id'));
  const supabase = await createClient();
  const { error } = await supabase.rpc('void_document', { doc_id: id, reason });
  if (error) return fail(SAVE_FAILED);
  revalidatePath('/documents');
  redirect(`/documents?id=${id}`);
}

export async function deleteDraft(_prev: ActionState, form: FormData): Promise<ActionState> {
  await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from('documents').update({ deleted_at: new Date().toISOString() })
    .eq('id', String(form.get('id'))).eq('status', 'draft').select('id');
  // 직원은 삭제한 뒤 행을 다시 읽을 수 있으므로 결과로 성공을 확인한다.
  if (error || !data.length) return fail(SAVE_FAILED);
  revalidatePath('/documents');
  redirect('/documents');
}
