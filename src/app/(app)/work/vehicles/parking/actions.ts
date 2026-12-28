'use server';

import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isMonth } from '@/lib/calendar';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { cleanCarNo, isCarNo, monthText, readInput, readPaste, toVehicle, VEHICLE_TYPES, type Request, type Vehicle } from '@/lib/parking';
import { createClient } from '@/lib/supabase/server';
import { readWork, readWorkRecord } from '@/lib/work-data';
import { putFile, readUpload } from '@/lib/work-files';

const refresh = () => revalidatePath('/work', 'layout');
const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const admin = async () => (await requireUser()).role === 'admin';

/** 고른 차량을 그 달의 신청서로 저장한다. 차량 내용은 저장할 때의 것으로 남는다. */
export async function saveRequest(month: string, raw: unknown): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  if (!isMonth(month)) return fail('신청할 달을 확인해 주세요.');
  const input = readInput(raw);
  if ('error' in input) return fail(input.error);
  if (!input.ids.length) return fail('신청할 차량을 하나 이상 골라 주세요.');
  const { ids, ...rest } = input;
  if (Object.values(rest).some((v) => typeof v === 'string' && hasResidentNo(v))) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const records = await readWork(supabase, 'vehicles');
  const vehicles = ids.flatMap((id) => records.filter((r) => r.id === id).map(toVehicle));
  if (vehicles.length !== ids.length) return fail('고른 차량 중에 지워진 것이 있습니다. 화면을 새로고침해 주세요.');
  const request: Request = { ...rest, vehicles };
  const { data, error } = await supabase.from('parking_requests').update({ request }).eq('month', month).is('deleted_at', null).select('id');
  if (error) return fail(SAVE_FAILED);
  if (!data.length && (await supabase.from('parking_requests').insert({ month, request })).error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `${monthText(month)} 신청서를 저장했습니다. 차량 ${vehicles.length}대입니다.` };
}

const toRow = (v: Omit<Vehicle, 'id'>, old: Record<string, unknown> = {}) => ({ title: v.model || v.no, data: { ...old, type: v.type || null, car_no: v.no, user: v.driver, unit: v.unit, model: v.model, mobile: v.mobile } });

export async function saveVehicle(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  const type = text(form, 'type');
  const v = { type, no: cleanCarNo(text(form, 'no')), driver: text(form, 'driver'), unit: text(form, 'unit'), model: text(form, 'model'), mobile: text(form, 'mobile') };
  if (type && !(VEHICLE_TYPES as readonly string[]).includes(type)) return fail('구분을 다시 골라 주세요.');
  if (!isCarNo(v.no)) return fail('차량번호를 확인해 주세요. 예: 12가3456');
  if (Object.values(v).some((x) => x.length > 50)) return fail('한 칸에 50자까지 쓸 수 있습니다.');
  if (Object.values(v).some(hasResidentNo)) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const id = text(form, 'id');
  const all = await readWork(supabase, 'vehicles');
  if (all.some((r) => r.id !== id && r.status !== '종료' && toVehicle(r).no === v.no)) return fail(`${v.no}은(는) 이미 등록되어 있습니다.`);
  if (id) {
    const old = await readWorkRecord(supabase, id);
    if (old?.menu !== 'vehicles') return fail(SAVE_FAILED);
    // 차량 목록에서 따로 지은 이름은 그대로 둔다.
    const named = old.title !== (toVehicle(old).model || toVehicle(old).no);
    const row = toRow(v, old.data);
    const { data, error } = await supabase.from('work_records').update({ ...row, title: named ? old.title : row.title }).eq('id', id).is('deleted_at', null).select('id');
    if (error || !data.length) return fail(SAVE_FAILED);
  } else if ((await supabase.from('work_records').insert({ menu: 'vehicles', status: '사용 중', ...toRow(v) })).error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: `${v.no}을(를) 저장했습니다.` };
}

export async function pasteVehicles(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  const { vehicles, bad } = readPaste(String(form.get('lines') ?? '').slice(0, 20_000));
  if (bad.length) return fail(`${bad.join(', ')}번째 줄을 읽지 못했습니다. 차량번호가 두 번째 칸에 있는지 확인해 주세요.`);
  if (!vehicles.length) return fail('붙여 넣은 내용이 없습니다.');
  if (vehicles.length > 100) return fail('한 번에 100대까지 넣을 수 있습니다.');
  if (vehicles.some((v) => Object.values(v).some(hasResidentNo))) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const known = new Set((await readWork(supabase, 'vehicles')).filter((r) => r.status !== '종료').map((r) => toVehicle(r).no));
  let added = 0;
  // 한 대씩 넣어야 붙여 넣은 순서가 등록한 시각에 남는다.
  for (const v of vehicles) {
    if (known.has(v.no)) continue;
    known.add(v.no);
    if ((await supabase.from('work_records').insert({ menu: 'vehicles', status: '사용 중', ...toRow(v) })).error) { refresh(); return fail(`${added}대를 넣고 멈췄습니다. 다시 누르면 나머지를 이어서 넣습니다.`); }
    added += 1;
  }
  refresh();
  return { ok: true, message: `${added}대를 넣었습니다.${vehicles.length > added ? ` 이미 있는 ${vehicles.length - added}대는 그대로 두었습니다.` : ''}` };
}

export async function uploadForm(_prev: ActionState, form: FormData): Promise<ActionState> {
  if (!(await admin())) return fail(NO_PERMISSION);
  const upload = await readUpload(form, true);
  if (!upload) return fail('파일을 골라 주세요.');
  if ('error' in upload) return fail(upload.error);
  if (upload.mime === 'application/pdf') return fail('PDF가 아니라 그림 파일(PNG, JPG)로 올려 주세요.');
  const supabase = await createClient();
  const stored = await putFile(supabase, 'vehicles', upload);
  if (!stored) return fail(SAVE_FAILED);
  const file = await supabase.from('files').insert({ storage_bucket: 'work', storage_path: stored.path, mime: stored.mime, size: stored.bytes.length, sha256: createHash('sha256').update(stored.bytes).digest('hex') }).select('id').single();
  if (file.error || (await supabase.from('parking_forms').insert({ file_id: file.data.id })).error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '빈 양식을 올렸습니다.' };
}
