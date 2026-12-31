'use server';

// 끌어다 놓은 서류를 기록에 붙이고 그 업무를 완료하거나 진행 중으로 바꾼다. 무엇을 할지는 사람이 화면에서 확인하고 보낸다.
import { createHash } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { findRegister, REGISTERS, type Register, type RegisterKey } from '@/config/registers';
import { AiError, aiReady, readPaper } from '@/lib/ai';
import { requireUser } from '@/lib/auth';
import { isDate } from '@/lib/company';
import { addDays } from '@/lib/dates';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { todayInSeoul } from '@/lib/effective';
import { RESIDENT_NO_ERROR } from '@/lib/employees';
import { canFinish, canMake, fillData, type Reading, type Target } from '@/lib/intake';
import { carName, isCompanyCar, plate } from '@/lib/cars';
import { createClient } from '@/lib/supabase/server';
import { addNextTax } from '@/lib/tax-chain';
import { dayOf, isClosed, isRegisterKey, workHref } from '@/lib/work';
import { readFileNames, readWork, readWorkRecord } from '@/lib/work-data';
import { attachFile, putFile, readUpload } from '@/lib/work-files';

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const isAdmin = async () => (await requireUser()).role === 'admin';
/** 민감 영역(건강진단, 소송, 임원보수)은 여기서 넣지 않는다. 그 메뉴에서만 다룬다. */
const open = (Object.entries(REGISTERS) as [RegisterKey, Register][]).filter(([, r]) => !r.area);
const isOpen = (menu: string): menu is RegisterKey => isRegisterKey(menu) && open.some(([k]) => k === menu);

export type IntakeOptions = { targets: Target[]; ai: boolean; today: string; cars: { id: string; plate: string; name: string }[] };
/** 고를 수 있는 업무: 아직 안 끝난 것과 최근 넉 달 안에 끝낸 것. */
export async function intakeOptions(): Promise<IntakeOptions | null> {
  if (!(await isAdmin())) return null;
  const supabase = await createClient();
  const today = todayInSeoul();
  const [records, names] = await Promise.all([readWork(supabase), readFileNames(supabase)]);
  const files = new Map<string, number>();
  for (const f of names) files.set(f.record_id, (files.get(f.record_id) ?? 0) + 1);
  const targets = records.filter((r) => isOpen(r.menu) && (!isClosed(r) || dayOf(r) >= addDays(today, -120)))
    .map(({ id, menu, title, status, due_on, done_on, data, equipment_id }) => ({ id, menu, title, status, due_on, done_on, data, equipment_id, files: files.get(id) ?? 0 }));
  const cars = records.filter((r) => isCompanyCar(r) && r.status !== '종료').map((r) => ({ id: r.id, plate: plate(r), name: carName(r) }));
  return { targets, ai: aiReady(), today, cars };
}

export type FiledResult = { ok: true; href: string; message: string } | { ok: false; message: string };
const no = (message: string): FiledResult => ({ ok: false, message });

export async function fileIn(form: FormData): Promise<FiledResult> {
  if (!(await isAdmin())) return no('관리자만 넣을 수 있습니다.');
  const [menu, target, how] = [text(form, 'menu'), text(form, 'target'), text(form, 'how')];
  if (!isOpen(menu)) return no('들어갈 목록을 골라 주세요.');
  const register = findRegister(menu)!;
  const today = todayInSeoul();
  const [on, title, amountText] = [text(form, 'on'), text(form, 'title'), text(form, 'amount').replace(/,/g, '')];
  if (on && (!isDate(on) || (how === 'done' && on > today))) return no('날짜를 확인해 주세요. 끝낸 날은 오늘보다 뒤일 수 없습니다.');
  if (amountText && !/^\d{1,12}$/.test(amountText)) return no('금액은 숫자만 적어 주세요.');
  const read = { on: on || null, amount: amountText ? Number(amountText) : null, type: text(form, 'type').slice(0, 50) || null, period: text(form, 'period').slice(0, 100) || null };
  if ([title, read.period ?? ''].some(hasResidentNo)) return no(RESIDENT_NO_ERROR);
  const supabase = await createClient();

  const upload = await readUpload(form);
  if (!upload) return no('파일이 비어 있습니다.');
  if ('error' in upload) return no(upload.error);
  // 같은 파일을 두 번 넣지 않는다.
  const { data: same } = await supabase.from('work_files').select('name, files!inner(sha256)').eq('files.sha256', createHash('sha256').update(upload.bytes).digest('hex')).is('deleted_at', null).limit(1);
  if (same?.length) return no(`같은 파일이 이미 있습니다: ${same[0].name}`);

  const made = target === 'new';
  const record = made ? null : await readWorkRecord(supabase, target);
  if (!made && (!record || record.menu !== menu)) return no('고른 업무를 찾지 못했습니다. 창을 닫고 다시 놓아 주세요.');
  if (made && !canMake(menu)) return no(`'${register.label}'은 더 적을 칸이 있어 여기서 새로 만들 수 없습니다. 그 메뉴에서 먼저 등록해 주세요.`);
  if (made && (!title || title.length > 200)) return no('업무 이름을 200자 안으로 적어 주세요.');
  if (how === 'done' && !canFinish(menu)) return no('이 목록은 결과를 골라야 완료됩니다. 파일만 붙이고 그 기록에서 완료해 주세요.');
  const car = text(form, 'car');
  if (made && register.unit) { const unit = await readWorkRecord(supabase, car); if (!unit || !isCompanyCar(unit)) return no('차량을 골라 주세요. 목록에 없으면 차량 목록에 회사 차량으로 먼저 등록합니다.'); }
  const data = fillData(menu, record?.data ?? {}, read);
  const lacking = made && register.fields.find((f) => f.required && (data[f.key] ?? '') === '');
  if (lacking) return no(`${lacking.label}을(를) 적어 주세요.`);

  const stored = await putFile(supabase, menu, upload);
  if (!stored) return no('파일을 올리지 못했습니다. 다시 시도해 주세요.');
  let id = record?.id ?? '';
  if (made) {
    const { data: site } = await supabase.from('sites').select('id').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
    const { data: row, error } = await supabase.from('work_records').insert({ menu, title, status: register.kind === 'task' ? '진행 중' : '사용 중', due_on: register.kind === 'task' ? on || today : null, data, equipment_id: register.unit ? car : null, site_id: site?.id ?? null }).select('id').single();
    if (error) return no('저장하지 못했습니다. 다시 시도해 주세요.');
    id = row.id;
  } else if (!isClosed(record!)) {
    const { error } = await supabase.from('work_records').update({ data, ...(how === 'progress' && register.kind === 'task' && { status: '진행 중' }) }).eq('id', id);
    if (error) return no('저장하지 못했습니다. 다시 시도해 주세요.');
  }
  const href = workHref({ id, menu });
  const name = made ? title : record!.title;
  if (!(await attachFile(supabase, id, stored))) return no(`'${name}' 기록은 저장했지만 파일을 붙이지 못했습니다. 기록을 열어 다시 올려 주세요.`);
  let nextMade: string | undefined;
  if (how === 'done' && !(record && isClosed(record))) {
    const { error } = await supabase.rpc('finish_work', { target: id, finished: on || today, basis: '첨부 파일', basis_note: '', place: '', next_due: null, next_data: null });
    if (error) return no(`'${name}'에 파일은 붙였지만 완료로 바꾸지 못했습니다. 기록을 열어 완료해 주세요.`);
    nextMade = await addNextTax(supabase, { menu, title: name, data, risk: record?.risk ?? '보통', owner_id: record?.owner_id ?? null }, today).catch(() => undefined);
  }
  revalidatePath('/', 'layout');
  return { ok: true, href, message: `${register.label} · ${name}${how === 'done' ? ' · 완료' : how === 'progress' && !(record && isClosed(record)) ? ' · 진행 중' : ''}${nextMade ? `. 다음 달 '${nextMade}'도 만들었습니다` : ''}` };
}

export type AiResult = { ok: true; reading: Reading } | { ok: false; message: string };
/** 사람이 누를 때만 서류 사진을 AI 회사로 보내 읽는다. */
export async function aiRead(form: FormData): Promise<AiResult> {
  if (!(await isAdmin()) || !aiReady()) return { ok: false, message: 'AI 키가 아직 없습니다.' };
  const pages = form.getAll('page').filter((p): p is File => p instanceof File && p.size > 0 && p.size < 5_000_000).slice(0, 2);
  if (!pages.length) return { ok: false, message: '읽을 그림이 없습니다.' };
  try {
    const today = todayInSeoul();
    const r = await readPaper(await Promise.all(pages.map(async (p) => ({ data: Buffer.from(await p.arrayBuffer()).toString('base64') }))), open.map(([key, x]) => ({ key, label: x.label })), today);
    return { ok: true, reading: { kind: r.kind.slice(0, 40), menu: isOpen(r.menu) ? r.menu : undefined, title: r.title.slice(0, 200), type: r.tax_type || undefined, period: r.period.slice(0, 100) || undefined, amount: r.amount > 0 ? Math.round(r.amount) : undefined, on: isDate(r.date) && r.date <= today ? r.date : undefined, done: r.done, resident: false } };
  } catch (error) { return { ok: false, message: error instanceof AiError ? error.message : 'AI가 읽지 못했습니다. 다시 눌러 주세요.' }; }
}
