'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { POSTING_TYPES, postingItem } from '@/config/postings';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { readContacts, wageYear } from '@/lib/postings';
import { createClient } from '@/lib/supabase/server';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

const refresh = () => revalidatePath('/', 'layout');

/** 붙였다고 기록한다. 같은 서류를 전에 붙인 기록은 내린 것으로 바꿀 수 있다. */
export async function savePosting(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const item = postingItem(text('item'));
  const title = item?.label ?? text('title');
  const type = item?.type ?? POSTING_TYPES.find((t) => t === text('type'));
  const [place, on, due_on] = [text('place'), text('on'), text('due_on')];
  const today = todayInSeoul();
  if (!title || title.length > 200 || !type) return fail('서류 이름과 구분을 적어 주세요.');
  if (!place || place.length > 200) return fail('붙인 곳을 적어 주세요. 예: 휴게실 게시판');
  if (!isDate(on) || on > today) return fail('붙인 날을 확인해 주세요. 오늘보다 뒤일 수 없습니다.');
  if (due_on && (!isDate(due_on) || due_on < on)) return fail('바꾸거나 뗄 날은 붙인 날보다 뒤여야 합니다.');
  if (!item && type === '기간 게시' && !due_on) return fail('기간 게시는 떼는 날을 적어 주세요.');
  if ([title, place].some(hasResidentNo)) return fail(RESIDENT_NO_ERROR);
  const upload = await readUpload(form);
  if (upload && 'error' in upload) return fail(upload.error);
  const supabase = await createClient();
  const stored = upload && await putFile(supabase, 'postings', upload);
  if (upload && !stored) return fail('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  const year = item?.key === 'wage' ? String(wageYear(today)) : '';
  const { data, error } = await supabase.from('work_records').insert({ menu: 'postings', title: year ? `${year}년 ${title}` : title, status: '사용 중', due_on: due_on || null, data: { type, item: item?.label ?? null, place, on, year } }).select('id').single();
  if (error) return fail(SAVE_FAILED);
  if (stored && !(await attachFile(supabase, data.id, stored))) return fail('붙인 기록은 저장했지만 파일을 올리지 못했습니다. 전체 목록에서 파일을 다시 올려 주세요.');
  if (item && form.get('replace') === 'on') await supabase.from('work_records').update({ status: '종료' }).eq('menu', 'postings').eq('status', '사용 중').eq('data->>item', item.label).neq('id', data.id).is('deleted_at', null);
  refresh();
  redirect(item ? `/postings?item=${item.key}` : `/postings?id=${data.id}`);
}

export async function takeDown(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { data, error } = await (await createClient()).from('work_records').update({ status: '종료' }).eq('id', String(form.get('id'))).eq('menu', 'postings').is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '내린 것으로 바꿨습니다. 기록은 전체 목록에 남습니다.' };
}

export async function saveContacts(raw: unknown): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const body = readContacts(raw);
  if (!body.people.length) return fail('연락망에 넣을 사람을 한 명 이상 적어 주세요.');
  if ([body.note, ...[...body.people, ...body.outside].flatMap((p) => [p.name, p.role, p.phone])].some(hasResidentNo)) return fail(RESIDENT_NO_ERROR);
  const supabase = await createClient();
  const { data, error } = await supabase.from('posting_docs').update({ body }).eq('key', 'contacts').is('deleted_at', null).select('id');
  if (error) return fail(SAVE_FAILED);
  if (!data.length && (await supabase.from('posting_docs').insert({ key: 'contacts', body })).error) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '비상연락망을 저장했습니다.' };
}
