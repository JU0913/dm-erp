'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { CARE_PATH } from '@/config/cars';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { careOf, carName, isCareType, isCompanyCar, NEXT } from '@/lib/cars';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { createClient } from '@/lib/supabase/server';
import { readWork, readWorkRecord } from '@/lib/work-data';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

/** 한 일을 적고 다음 예정을 잡는다. 같은 차, 같은 구분의 예정이 있으면 그것을 끝낸 것으로 바꾼다. */
export async function saveCare(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const text = (k: string) => String(form.get(k) ?? '').trim();
  const [carId, type, on, next, title, partner, note] = ['car', 'type', 'on', 'next', 'title', 'partner', 'note'].map(text);
  const [amount, km] = ['amount', 'km'].map((k) => text(k).replace(/,/g, ''));
  const today = todayInSeoul();
  const supabase = await createClient();
  const car = await readWorkRecord(supabase, carId);
  if (!car || !isCompanyCar(car)) return fail('차량을 골라 주세요.');
  if (!isCareType(type)) return fail('구분을 골라 주세요.');
  if (!on && !next) return fail('한 날이나 다음 날짜 가운데 하나는 적어 주세요.');
  if (on && (!isDate(on) || on > today)) return fail('한 날을 확인해 주세요. 오늘보다 뒤면 다음 날짜 칸에 적습니다.');
  if (next && (!isDate(next) || (on && next <= on))) return fail(`${NEXT[type].label}을 확인해 주세요. 한 날보다 뒤여야 합니다.`);
  if (title.length > 150 || partner.length > 200 || note.length > 2000) return fail('내용이 너무 깁니다. 줄여서 적어 주세요.');
  if ([amount, km].some((v) => v && !/^\d{1,10}$/.test(v))) return fail('금액과 주행거리는 숫자만 적어 주세요.');
  if ([title, partner, note].some(hasResidentNo)) return fail(RESIDENT_NO_ERROR);
  const upload = await readUpload(form);
  if (upload && 'error' in upload) return fail(upload.error);
  if (upload && !on) return fail('영수증은 한 날을 적어야 함께 저장됩니다.');
  const stored = upload && await putFile(supabase, 'car-care', upload);
  if (upload && !stored) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');

  const { data: site } = await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  const { next: planned } = careOf(await readWork(supabase, 'car-care'), carId);
  const plan = planned(type);
  if (on) {
    const row = { title: title || `${type} · ${carName(car)}`, status: '완료', done_on: on, evidence: stored ? '첨부 파일' : '직접 확인', evidence_note: stored ? '' : '차량 관리내역에 직접 적음', note, data: { type, on, partner: partner || null, amount: amount ? Number(amount) : null, km: km ? Number(km) : null } };
    const { data, error } = plan
      ? await supabase.from('work_records').update(row).eq('id', plan.id).neq('status', '완료').select('id')
      : await supabase.from('work_records').insert({ ...row, menu: 'car-care', due_on: on, equipment_id: carId, site_id: site?.id ?? null }).select('id');
    if (error || !data.length) return fail(SAVE_FAILED);
    if (stored && !(await attachFile(supabase, data[0].id, stored))) return fail('내역은 저장했지만 파일을 붙이지 못했습니다. 그 내역을 열어 다시 올려 주세요.');
  }
  if (next) {
    const { error } = !on && plan
      ? await supabase.from('work_records').update({ due_on: next }).eq('id', plan.id)
      : await supabase.from('work_records').insert({ menu: 'car-care', title: `${NEXT[type].title} · ${carName(car)}`, due_on: next, equipment_id: carId, risk: type === '보험 가입·갱신' || type === '자동차 검사' ? '높음' : '보통', data: { type }, site_id: site?.id ?? null });
    if (error) return fail(on ? '한 일은 저장했지만 다음 날짜를 잡지 못했습니다. 한 날을 비우고 다음 날짜만 다시 적어 주세요.' : SAVE_FAILED);
  }
  revalidatePath('/', 'layout');
  redirect(`${CARE_PATH}?v=${carId}`);
}
