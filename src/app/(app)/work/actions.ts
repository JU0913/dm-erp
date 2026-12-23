'use server';

import { createHash, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { findRegister, registerPath, statusesOf } from '@/config/registers';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate, readFields } from '@/lib/company';
import { isPdf, MAX_PAPER_BYTES } from '@/lib/corp-papers';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { detectImage } from '@/lib/image';
import { createClient } from '@/lib/supabase/server';
import { RISKS } from '@/lib/tasks';
import { canRepeat, carryOver, checkFinish, hasCardNo, isRegisterKey, PAPERS, QUICK_MENUS, workHref } from '@/lib/work';
import { canSeeWork, readWorkFiles, readWorkRecord } from '@/lib/work-data';

type Client = Awaited<ReturnType<typeof createClient>>;
const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const refresh = () => revalidatePath('/', 'layout');

/** 관리자이고, 민감 영역이면 지정까지 받았는지. RLS가 한 번 더 막는다. */
async function allowed(menu: string): Promise<Client | null> {
  if ((await requireUser()).role !== 'admin' || !findRegister(menu)) return null;
  const supabase = await createClient();
  return (await canSeeWork(supabase, menu)) ? supabase : null;
}

export async function saveWork(_prev: ActionState, form: FormData): Promise<ActionState> {
  const [menu, id] = [text(form, 'menu'), text(form, 'id')];
  const supabase = await allowed(menu);
  if (!supabase || !isRegisterKey(menu)) return fail(NO_PERMISSION);
  const register = findRegister(menu)!;
  const title = text(form, 'title');
  if (!title || title.length > 200) return fail(`${register.title}을(를) 200자 안으로 적어 주세요.`);
  const { values, error: invalid } = readFields(form, register.fields);
  if (invalid) return fail(invalid);
  const due_on = register.due ? text(form, 'due_on') : '';
  if (register.kind === 'task' && !due_on) return fail(`${register.due}을(를) 입력해 주세요. 기한이 있어야 할 일과 달력에 나옵니다.`);
  if (due_on && !isDate(due_on)) return fail(`${register.due} 날짜를 확인해 주세요.`);
  const status = statusesOf(register).find((s) => s === text(form, 'status'));
  const risk = RISKS.find((r) => r === text(form, 'risk')) ?? '보통';
  const paper = PAPERS.find((p) => p === text(form, 'paper')) ?? '필요 없음';
  const [paper_place, note] = [text(form, 'paper_place'), text(form, 'note')];
  if (!status) return fail('상태를 골라 주세요.');
  if (paper === '받음' && !paper_place) return fail('받은 종이 서류를 어디에 보관했는지 적어 주세요.');
  if (paper_place.length > 200) return fail('보관 위치는 200자까지 쓸 수 있습니다.');
  if (note.length > 2000) return fail('특이사항은 2,000자까지 쓸 수 있습니다.');
  const written = [title, note, paper_place, ...Object.values(values).filter((v) => typeof v === 'string')].map(String);
  if (written.some(hasResidentNo)) return fail(RESIDENT_NO_ERROR);
  if (menu === 'cards' && (written.some(hasCardNo) || (values.last4 && !/^\d{4}$/.test(String(values.last4))))) return fail('카드번호는 끝 4자리만 적어 주세요. 전체 번호는 저장하지 않습니다.');
  const equipment_id = register.equipment ? text(form, 'equipment_id') || null : null;
  if (register.equipment === 'required' && !equipment_id) return fail('설비를 골라 주세요. 목록에 없으면 설비대장에 먼저 등록합니다.');
  const row = { title, status, risk, due_on: due_on || null, owner_id: text(form, 'owner_id') || null, equipment_id, data: values, note, paper, paper_place };
  const { data: site } = id ? { data: null } : await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  // 끝난 기록은 완료를 취소해야 고칠 수 있다.
  const { data, error } = id
    ? await supabase.from('work_records').update(row).eq('id', id).eq('menu', menu).neq('status', '완료').is('deleted_at', null).select('id')
    : await supabase.from('work_records').insert({ ...row, menu, site_id: site?.id ?? null, source_id: text(form, 'source_id') || null }).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  redirect(workHref({ id: data[0].id, menu }));
}

export async function finishWork(_prev: ActionState, form: FormData): Promise<ActionState> {
  const id = text(form, 'id');
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const record = await readWorkRecord(supabase, id);
  const register = record && findRegister(record.menu);
  if (!record || register?.kind !== 'task') return fail(SAVE_FAILED);
  const today = todayInSeoul();
  const v = { done_on: text(form, 'done_on'), evidence: text(form, 'evidence'), evidence_note: text(form, 'evidence_note'), place: text(form, 'place'), files: (await readWorkFiles(supabase, id)).length };
  const problem = checkFinish(v, today);
  if (problem) return fail(problem);
  const next = canRepeat(register) ? text(form, 'next_due') : '';
  if (next && (!isDate(next) || next <= v.done_on)) return fail('다음 기한은 끝낸 날보다 뒤여야 합니다.');
  if (v.place.length > 200 || v.evidence_note.length > 500) return fail('보관 위치는 200자, 확인한 내용은 500자까지 쓸 수 있습니다.');
  if (hasResidentNo(v.evidence_note) || hasResidentNo(v.place)) return fail(RESIDENT_NO_ERROR);
  const { error } = await supabase.rpc('finish_work', {
    target: id, finished: v.done_on, basis: v.evidence, basis_note: v.evidence_note, place: v.place, next_due: next || null, next_data: next ? carryOver(register, record.data) : null,
  });
  if (error) return fail(error.message.includes('work_not_open') ? '이미 완료한 일입니다. 화면을 새로 고쳐 주세요.' : SAVE_FAILED);
  refresh();
  redirect(workHref(record));
}

/** 완료를 취소하고 진행 중으로 되돌린다. 다음 차례로 만든 업무는 그대로 둔다. */
export async function reopenWork(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { data, error } = await (await createClient()).from('work_records').update({ status: '진행 중', done_on: null, evidence: null, evidence_note: '' })
    .eq('id', text(form, 'id')).eq('status', '완료').is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '완료를 취소했습니다.' };
}

export async function deleteWork(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const record = await readWorkRecord(supabase, text(form, 'id'));
  if (!record) return fail(SAVE_FAILED);
  if (record.menu === 'equipment') {
    const { count } = await supabase.from('work_records').select('id', { count: 'exact', head: true }).eq('equipment_id', record.id).is('deleted_at', null);
    if (count) return fail(`이 설비로 적은 점검·수리 이력이 ${count}건 있어 삭제할 수 없습니다. 더 쓰지 않으면 상태를 '종료'로 바꾸세요.`);
  }
  const { error } = await supabase.from('work_records').update({ deleted_at: new Date().toISOString() }).eq('id', record.id);
  if (error) return fail(SAVE_FAILED);
  refresh();
  redirect(registerPath(record.menu));
}

export async function addWorkFile(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const record = await readWorkRecord(supabase, text(form, 'id'));
  if (!record) return fail(SAVE_FAILED);
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return fail('파일을 골라 주세요.');
  if (file.size > MAX_PAPER_BYTES) return fail('파일은 20MB까지 올릴 수 있습니다.');
  if (form.get('masked') !== 'on') return fail('주민등록번호가 보이지 않는지 확인하고 체크해 주세요.');
  if (hasResidentNo(file.name)) return fail(RESIDENT_NO_ERROR);
  const bytes = new Uint8Array(await file.arrayBuffer());
  const type = isPdf(bytes) ? { mime: 'application/pdf', ext: 'pdf' } : detectImage(bytes);
  if (!type) return fail('PDF나 사진(PNG, JPG, WebP)만 올릴 수 있습니다. 한글·워드·엑셀 파일은 PDF로 저장해서 올려 주세요.');
  const storage_path = `${record.menu}/${randomUUID()}.${type.ext}`;
  const uploaded = await supabase.storage.from('work').upload(storage_path, bytes, { contentType: type.mime });
  if (uploaded.error) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  const saved = await supabase.from('files').insert({ storage_bucket: 'work', storage_path, mime: type.mime, size: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') }).select('id').single();
  if (saved.error) return fail(SAVE_FAILED);
  const { error } = await supabase.from('work_files').insert({ record_id: record.id, file_id: saved.data.id, name: file.name.slice(0, 200) || `첨부.${type.ext}` });
  if (error) return fail(SAVE_FAILED);
  refresh();
  redirect(workHref(record));
}

export async function deleteWorkFile(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const supabase = await createClient();
  const { data: file } = await supabase.from('work_files').select('record_id').eq('id', text(form, 'id')).is('deleted_at', null).maybeSingle();
  const record = file && await readWorkRecord(supabase, file.record_id);
  if (!record) return fail(SAVE_FAILED);
  if (record.evidence === '첨부 파일' && (await readWorkFiles(supabase, record.id)).length === 1) return fail('완료한 근거로 쓴 파일입니다. 완료를 먼저 취소해 주세요.');
  const { error } = await supabase.from('work_files').update({ deleted_at: new Date().toISOString() }).eq('id', text(form, 'id'));
  if (error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '첨부를 삭제했습니다.' };
}

/** 홈의 빠른 업무등록. 분류를 고르면 그 메뉴의 관리대장에, 아니면 할 일에 넣는다. */
export async function quickAdd(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const [title, due_on, menu] = [text(form, 'title'), text(form, 'due_on'), text(form, 'menu')];
  const risk = RISKS.find((r) => r === text(form, 'risk')) ?? '보통';
  if (!title || title.length > 200) return fail('업무 이름을 200자 안으로 적어 주세요.');
  if (!isDate(due_on)) return fail('마감일을 입력해 주세요.');
  if (hasResidentNo(title)) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  if (!menu) {
    const today = todayInSeoul();
    const { error } = await supabase.from('tasks').insert({ title, start_on: due_on < today ? due_on : today, due_on, risk, note: '' });
    if (error) return fail(SAVE_FAILED);
  } else {
    if (!isRegisterKey(menu) || !QUICK_MENUS.includes(menu)) return fail('분류를 다시 골라 주세요.');
    const { data: site } = await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
    const { data, error } = await supabase.from('work_records').insert({ menu, title, due_on, risk, site_id: site?.id ?? null }).select('id');
    if (error || !data.length) return fail(SAVE_FAILED);
    refresh();
    redirect(workHref({ id: data[0].id, menu }));
  }
  refresh();
  return { ok: true, message: `'${title}'을(를) 할 일에 넣었습니다.` };
}
