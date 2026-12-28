'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { checkDef, isCheck } from '@/config/checks';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate, readFields } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { isCheckup, readRoster, rosterSummary } from '@/lib/checkup';
import { createClient } from '@/lib/supabase/server';
import { RISKS } from '@/lib/tasks';
import { carryOver, checkFinish, workHref } from '@/lib/work';
import { canSeeWork, readWorkFiles, readWorkRecord } from '@/lib/work-data';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

/** 점검·검사를 예정으로 넣거나, 마친 검사를 결과·증빙·다음 예정까지 한 번에 저장한다. */
export async function saveCheck(_prev: ActionState, form: FormData): Promise<ActionState> {
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const check = text('check');
  if ((await requireUser()).role !== 'admin' || !isCheck(check)) return fail(NO_PERMISSION);
  const def = checkDef(check);
  const supabase = await createClient();
  if (!(await canSeeWork(supabase, def.menu))) return fail(NO_PERMISSION);
  const did = text('mode') === 'did';
  const id = text('id');
  const before = id ? await readWorkRecord(supabase, id) : null;
  if (id && (!before || before.menu !== def.menu || before.status === '완료')) return fail('이미 완료했거나 없어진 기록입니다. 화면을 새로 고쳐 주세요.');

  const title = text('title');
  if (!title || title.length > 200) return fail(`${def.title}을(를) 200자 안으로 적어 주세요.`);
  // 화면에 나오지 않은 칸은 원래 값을 그대로 둔다.
  const { values, error: invalid } = readFields(form, def.fields.filter((f) => form.has(f.key)));
  if (invalid) return fail(invalid);
  const today = todayInSeoul();
  const [due_on, done_on, next] = [text('due_on'), did ? text('done_on') : '', did ? text('next_due') : ''];
  if (!did && !due_on) return fail('검사 예정일을 입력해 주세요. 그래야 할 일과 달력에 나옵니다.');
  if (due_on && !isDate(due_on)) return fail('예정일을 확인해 주세요.');
  if (did && (!isDate(done_on) || done_on > today)) return fail('실시한 날을 확인해 주세요. 오늘보다 뒤일 수 없습니다.');
  if (next && (!isDate(next) || next <= done_on)) return fail('다음 검사 예정일은 실시한 날보다 뒤여야 합니다.');
  const cycle = Number(values.cycle ?? 0);
  if (cycle > 120) return fail('주기는 120개월까지 적을 수 있습니다.');
  const [paper_place, note, evidence_note] = [text('paper_place'), text('note'), text('evidence_note')];
  if (paper_place.length > 200 || evidence_note.length > 500 || note.length > 2000) return fail('적은 내용이 너무 깁니다. 줄여 주세요.');
  let roster: Record<string, string> = {};
  if (isCheckup(check) && form.has('roster')) {
    const picked = readRoster(form.get('roster'));
    if (!picked.length) return fail('건강진단을 받을 직원을 한 명 이상 골라 주세요.');
    if (picked.some((r) => r.on && r.on > today)) return fail('받은 날은 오늘보다 뒤일 수 없습니다.');
    const { data: staff } = await supabase.from('employees').select('id, name').in('id', picked.map((r) => r.id)).is('deleted_at', null);
    const names = new Map(staff?.map((x) => [x.id, x.name]));
    if (picked.some((r) => !names.has(r.id))) return fail('명단에 지워진 직원이 있습니다. 화면을 새로고침해 주세요.');
    const list = picked.map((r) => ({ ...r, name: names.get(r.id)! }));
    const sum = rosterSummary(list);
    roster = { roster: JSON.stringify(list), people: sum.people, result: sum.result, left: sum.leftText };
  }
  const data = { ...before?.data, check, ...values, ...roster, ...(did && { on: done_on }) };
  if ([title, note, paper_place, evidence_note, ...Object.values(values)].some((v) => typeof v === 'string' && hasResidentNo(v))) return fail(RESIDENT_NO_ERROR);

  const upload = did ? await readUpload(form) : null;
  if (upload && 'error' in upload) return fail(upload.error);
  const files = (before ? (await readWorkFiles(supabase, before.id)).length : 0) + Number(Boolean(upload));
  const evidence = files ? '첨부 파일' : paper_place ? '종이 서류' : '직접 확인';
  if (did) {
    const problem = !files && !paper_place && !evidence_note ? '증빙이 하나는 있어야 합니다. 파일을 올리거나, 종이 보관 위치나 직접 확인한 내용을 적어 주세요.' : checkFinish({ done_on, evidence, evidence_note, place: paper_place, files }, today);
    if (problem) return fail(problem);
  }
  // 파일을 먼저 올려 둔다. 올리지 못하면 기록도 만들지 않아 다시 눌러도 겹치지 않는다.
  const stored = upload && await putFile(supabase, def.menu, upload);
  if (upload && !stored) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  const row = {
    title, data, note, due_on: due_on || done_on, owner_id: text('owner_id') || null, risk: RISKS.find((r) => r === text('risk')) ?? '높음',
    equipment_id: def.equipment ? text('equipment_id') || null : null, ...(did && paper_place && { paper: '받음', paper_place }),
  };
  const { data: site } = before ? { data: null } : await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  const saved = before
    ? await supabase.from('work_records').update(row).eq('id', before.id).neq('status', '완료').is('deleted_at', null).select('id')
    : await supabase.from('work_records').insert({ ...row, status: '예정', menu: def.menu, site_id: site?.id ?? null }).select('id');
  if (saved.error || !saved.data.length) return fail(SAVE_FAILED);
  const target = saved.data[0].id as string;
  if (stored && !(await attachFile(supabase, target, stored))) return fail(SAVE_FAILED);
  if (did) {
    const { error } = await supabase.rpc('finish_work', { target, finished: done_on, basis: evidence, basis_note: evidence_note, place: paper_place, next_due: next || null, next_data: next ? carryOver(def, data, true) : null });
    if (error) return fail(SAVE_FAILED);
  }
  revalidatePath('/', 'layout');
  redirect(workHref({ id: target, menu: def.menu }));
}
