'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { findRegister, registerPath, statusesOf, type RegisterKey } from '@/config/registers';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate, readFields } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { createClient } from '@/lib/supabase/server';
import { isQuick, openHref } from '@/lib/quick';
import { RISKS, type Risk } from '@/lib/tasks';
import { addNextTax } from '@/lib/tax-chain';
import { taxData } from '@/lib/taxes';
import { canRepeat, carryOver, checkFinish, hasCardNo, isRegisterKey, PAPERS, workHref } from '@/lib/work';
import { canSeeWork, readWorkFiles, readWorkRecord } from '@/lib/work-data';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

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
  let title = text(form, 'title');
  if (register.person) {
    const { data: person } = await supabase.from('employees').select('name').eq('id', text(form, 'owner_id') || '00000000-0000-0000-0000-000000000000').is('deleted_at', null).maybeSingle();
    if (!person) return fail(`${register.person}을 직원명부에서 골라 주세요.`);
    title = person.name;
  }
  if (!title || title.length > 200) return fail(`${register.title}을(를) 200자 안으로 적어 주세요.`);
  const { values, error: invalid } = readFields(form, register.fields);
  if (invalid) return fail(invalid);
  const due_on = register.due ? text(form, 'due_on') : '';
  if (register.kind === 'task' && !due_on) return fail(`${register.due}을(를) 입력해 주세요. 기한이 있어야 할 일과 달력에 나옵니다.`);
  if (due_on && !isDate(due_on)) return fail(`${register.due} 날짜를 확인해 주세요.`);
  // 만료일 칸에 발급일을 적으면 기한이 지난 것으로 나온다.
  if (menu === 'permits' && due_on && values.issued_on && due_on <= String(values.issued_on)) return fail('갱신·만료일이 발급받은 날과 같거나 더 빠릅니다. 갱신 기간이 없는 증명서면 비워 두세요.');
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
  if (register.equipment === 'required' && !equipment_id) return fail(register.unit ? `${register.unit.label}을 골라 주세요. 목록에 없으면 차량 목록에 '회사 차량'으로 먼저 등록합니다.` : '설비를 골라 주세요. 목록에 없으면 설비대장에 먼저 등록합니다.');
  const row = { title, status, risk, due_on: due_on || null, owner_id: text(form, 'owner_id') || null, equipment_id, data: values, note, paper, paper_place };
  const { data: site } = id ? { data: null } : await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  // 등록하면서 고른 파일. 올리지 못하면 기록도 만들지 않아 다시 눌러도 겹치지 않는다.
  const upload = id ? null : await readUpload(form);
  if (upload && 'error' in upload) return fail(upload.error);
  const stored = upload && await putFile(supabase, menu, upload);
  if (upload && !stored) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  // 끝난 기록은 완료를 취소해야 고칠 수 있다.
  const { data, error } = id
    ? await supabase.from('work_records').update(row).eq('id', id).eq('menu', menu).neq('status', '완료').is('deleted_at', null).select('id')
    : await supabase.from('work_records').insert({ ...row, menu, site_id: site?.id ?? null, source_id: text(form, 'source_id') || null }).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  if (stored && !(await attachFile(supabase, data[0].id, stored))) return fail('기록은 저장했지만 파일을 붙이지 못했습니다. 목록에서 기록을 열어 파일을 다시 올려 주세요.');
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
  if (!next) await addNextTax(supabase, record, today).catch(() => undefined);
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
  if (record.menu === 'equipment' || record.menu === 'vehicles') {
    const { count } = await supabase.from('work_records').select('id', { count: 'exact', head: true }).eq('equipment_id', record.id).is('deleted_at', null);
    if (count) return fail(`${record.menu === 'vehicles' ? '이 차로 적은 관리내역이' : '이 설비로 적은 점검·수리 이력이'} ${count}건 있어 삭제할 수 없습니다. 더 쓰지 않으면 상태를 '종료'로 바꾸세요.`);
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
  const upload = await readUpload(form, record.menu === 'msds');
  if (!upload) return fail('파일을 골라 주세요.');
  if ('error' in upload) return fail(upload.error);
  const stored = await putFile(supabase, record.menu, upload);
  if (!stored) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  if (!(await attachFile(supabase, record.id, stored))) return fail(SAVE_FAILED);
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

/** 업무 이름과 기한만으로 관리대장에 넣는다. 적을 것이 더 있는 메뉴면 채운 등록 화면으로 보낸다. */
async function putInMenu(menu: string, v: { title: string; due_on: string; risk: Risk; note?: string }): Promise<ActionState> {
  if (!isRegisterKey(menu)) return fail('넣을 목록을 다시 골라 주세요.');
  if (!isQuick(menu)) redirect(openHref(menu, v.title, v.due_on));
  const supabase = await createClient();
  const { data: site } = await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  const { data, error } = await supabase.from('work_records').insert({ menu, title: v.title, due_on: v.due_on, risk: v.risk, note: v.note ?? '', site_id: site?.id ?? null, ...(menu === 'taxes' && { data: taxData(v.title, todayInSeoul()) }) }).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: data[0].id };
}
const readQuick = (form: FormData) => ({ title: text(form, 'title'), due_on: text(form, 'due_on'), risk: RISKS.find((r) => r === text(form, 'risk')) ?? '보통' as Risk, note: text(form, 'note') });
function checkQuick({ title, due_on, note }: ReturnType<typeof readQuick>): ActionState {
  if (!title || title.length > 200) return fail('업무 이름을 200자 안으로 적어 주세요.');
  if (!isDate(due_on)) return fail('마감일을 입력해 주세요.');
  return hasResidentNo(title) || hasResidentNo(note) ? fail(RESIDENT_NO_ERROR) : null;
}

/** 홈의 빠른 업무등록. 목록을 고르면 그 메뉴의 관리대장에, 아니면 할 일에 넣는다. */
export async function quickAdd(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const [v, menu] = [readQuick(form), text(form, 'menu')];
  const wrong = checkQuick(v);
  if (wrong) return wrong;
  if (menu) {
    const result = await putInMenu(menu, v);
    if (!result?.ok) return result;
    redirect(workHref({ id: result.message, menu: menu as RegisterKey }));
  }
  const today = todayInSeoul();
  const { error } = await (await createClient()).from('tasks').insert({ title: v.title, start_on: v.due_on < today ? v.due_on : today, due_on: v.due_on, risk: v.risk, note: '' });
  if (error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `'${v.title}'을(를) 할 일에 넣었습니다.` };
}

/** 할 일에만 있던 업무를 관리대장으로 옮긴다. 옮긴 뒤 할 일의 것은 지워 두 번 나오지 않게 한다. */
export async function moveTask(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const menu = text(form, 'menu');
  if (!isRegisterKey(menu) || !isQuick(menu)) return fail('옮길 목록을 골라 주세요.');
  const supabase = await createClient();
  const { data: task } = await supabase.from('tasks').select('id, title, due_on, risk, note').eq('id', text(form, 'id')).eq('kind', 'task').eq('status', 'open').is('source_key', null).is('deleted_at', null).maybeSingle();
  if (!task) return fail('이미 처리했거나 옮긴 일입니다. 화면을 새로 고쳐 주세요.');
  const result = await putInMenu(menu, task as ReturnType<typeof readQuick>);
  if (!result?.ok) return result;
  const { error } = await supabase.from('tasks').update({ deleted_at: new Date().toISOString() }).eq('id', task.id);
  if (error) return fail('목록에는 넣었지만 할 일에서 지우지 못했습니다. 할 일에서 직접 삭제해 주세요.');
  refresh();
  redirect(workHref({ id: result.message, menu }));
}
