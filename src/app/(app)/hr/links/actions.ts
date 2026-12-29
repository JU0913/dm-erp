'use server';

import { revalidatePath } from 'next/cache';
import { headers } from 'next/headers';
import { fail, NO_PERMISSION, SAVE_FAILED, type ActionState } from '@/lib/action-state';
import { requireUser } from '@/lib/auth';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { driveUrl, isSpot, readLines } from '@/lib/drive-links';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { ELSEWHERE, isThisPc, openPath, pcPath, whyNot } from '@/lib/pc-files';
import { createClient } from '@/lib/supabase/server';

const refresh = () => revalidatePath('/hr', 'layout');
const thisPc = async () => isThisPc((await headers()).get('host'));

/** 저장해 둔 위치의 파일만 연다. 화면에서는 번호만 받는다. */
export async function openLink(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { data } = await (await createClient()).from('drive_links').select('name, path').eq('id', String(form.get('id'))).is('deleted_at', null).maybeSingle();
  if (!data?.path) return fail('연결한 위치가 없습니다. 화면을 새로 고쳐 주세요.');
  if (!(await thisPc())) return fail(`${ELSEWHERE}\n${data.path}`);
  const problem = await whyNot(data.path);
  if (problem) return fail(problem);
  openPath(data.path);
  return { ok: true, message: `'${data.name}'을(를) 열고 있습니다. 창이 안 보이면 화면 맨 아래 작업 표시줄에서 깜박이는 것을 누르세요.` };
}
export async function saveLink(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const text = (key: string) => String(form.get(key) ?? '').trim();
  const [spot, name, url, path] = [form.get('spot'), text('name'), driveUrl(text('url')) ?? null, pcPath(text('path')) ?? null];
  if (!isSpot(spot) || !name || name.length > 100) return fail('보이는 곳과 이름을 적어 주세요.');
  if (!text('path') && !text('url')) return fail('C드라이브 위치를 넣어 주세요.');
  if (text('path') && !path) return fail('C드라이브 위치가 아닙니다. C:\\로 시작하는 위치를 붙여 넣어 주세요.');
  if (text('url') && !url) return fail('구글드라이브 주소가 아닙니다. 드라이브에서 파일을 오른쪽 클릭하고 공유 → 링크 복사를 누른 뒤 붙여 넣어 주세요.');
  if (hasResidentNo(`${name} ${path ?? ''}`)) return fail(RESIDENT_NO_ERROR);
  const problem = path && (await thisPc()) ? await whyNot(path) : undefined;
  if (problem) return fail(problem);
  const supabase = await createClient();
  const id = String(form.get('id') ?? '');
  const { data, error } = id ? await supabase.from('drive_links').update({ spot, name, url, path }).eq('id', id).is('deleted_at', null).select('id') : await supabase.from('drive_links').insert({ spot, name, url, path }).select('id');
  if (error || !data.length) return fail(error?.code === '23505' ? '이미 연결한 파일입니다.' : SAVE_FAILED);
  refresh();
  return { ok: true, message: `'${name}'을(를) 연결했습니다.` };
}
export async function pasteLinks(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { links, bad } = readLines(String(form.get('lines') ?? '').slice(0, 20_000));
  if (bad.length) return fail(`${bad.join(', ')}번째 줄을 읽지 못했습니다. '보이는 곳 | 이름 | C드라이브 위치' 모양인지 확인해 주세요.`);
  if (!links.length) return fail('붙여 넣은 내용이 없습니다.');
  if (links.some((l) => hasResidentNo(`${l.name} ${l.path ?? ''}`))) return fail(RESIDENT_NO_ERROR);
  if (await thisPc()) for (const l of links) {
    const problem = l.path && (await whyNot(l.path));
    if (problem) return fail(`${l.name}: ${problem}`);
  }
  const supabase = await createClient();
  const { data: old, error } = await supabase.from('drive_links').select('id, spot, name, url, path').is('deleted_at', null);
  if (error) return fail(SAVE_FAILED);
  const same = (a: string | null, b: string | null) => !!a && a.toLowerCase() === b?.toLowerCase();
  const fresh = links.filter((l, i) => !old.some((o) => same(o.url, l.url) || same(o.path, l.path)) && links.findIndex((x) => same(x.url, l.url) || same(x.path, l.path)) === i);
  // 이미 드라이브로 연결한 것에 C드라이브 위치를 넣으면 새로 만들지 않고 위치만 바꾼다.
  const moved = fresh.flatMap((l) => { const o = l.path && old.find((x) => x.spot === l.spot && x.name === l.name); return o ? [{ id: o.id as string, link: l }] : []; });
  for (const { id, link } of moved) if ((await supabase.from('drive_links').update({ path: link.path }).eq('id', id)).error) return fail(SAVE_FAILED);
  const added = fresh.filter((l) => !moved.some((m) => m.link === l));
  if (added.length && (await supabase.from('drive_links').insert(added)).error) return fail(SAVE_FAILED);
  refresh();
  const kept = links.length - fresh.length;
  return { ok: true, message: [moved.length && `${moved.length}개가 이제 C드라이브에서 열립니다.`, added.length && `${added.length}개를 연결했습니다.`, kept && `이미 있는 ${kept}개는 그대로 두었습니다.`].filter(Boolean).join(' ') };
}
export async function deleteLink(_prev: ActionState, form: FormData): Promise<ActionState> {
  if ((await requireUser()).role !== 'admin') return fail(NO_PERMISSION);
  const { data, error } = await (await createClient()).from('drive_links').update({ deleted_at: new Date().toISOString() }).eq('id', String(form.get('id'))).is('deleted_at', null).select('id');
  if (error || !data.length) return fail(SAVE_FAILED);
  refresh();
  return { ok: true, message: '연결을 지웠습니다. 파일은 그대로 있습니다.' };
}
