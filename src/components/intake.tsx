'use client';

// 화면 어디에나 파일을 끌어다 놓으면 읽어서 알맞은 업무에 넣는다. 올리는 칸 위에 놓으면 그 칸으로 들어간다.
import { FileUp, X } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { aiRead, fileIn, intakeOptions, type IntakeOptions } from '@/app/(app)/intake/actions';
import { MaskEditor } from '@/components/ui/mask-file';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { menuGroups, allMenuItems } from '@/config/menu';
import { CARE_TYPES } from '@/config/cars';
import { findRegister, type RegisterKey } from '@/config/registers';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { canFinish, canMake, matchTargets, readText, type Reading } from '@/lib/intake';
import type { Opened } from '@/lib/mask/open';
import { TAX_TYPES } from '@/lib/taxes';
import { isClosed, isRegisterKey } from '@/lib/work';

type How = 'done' | 'progress' | 'attach';
type Paper = {
  key: number; file: File; url: string; doc?: Opened; state: 'reading' | 'ready' | 'broken' | 'saving' | 'saved'; note: string; reading?: Reading; text: string;
  menu: string; target: string; title: string; amount: string; on: string; type: string; period: string; car: string; how: How; href?: string;
};
const ACCEPT = /\.(pdf|png|jpe?g|webp)$/i;
const MENUS = menuGroups.map((g) => ({ id: g.id, label: g.label, list: allMenuItems.filter((s) => s.group?.id === g.id && isRegisterKey(s.id) && !findRegister(s.id)?.area && s.id !== 'tbm-topics') })).filter((g) => g.list.length);
const hasFiles = (e: DragEvent) => Boolean(e.dataTransfer?.types.includes('Files'));
/** 놓은 자리의 올리기 칸. 칸이 들어 있는 폼이나 단추 전체를 놓는 자리로 본다. data-intake인 폼은 판독 창으로 보낸다. */
function zoneOf(target: EventTarget | null): { box: Element; field: HTMLInputElement } | null {
  const el = target instanceof Element ? target : null;
  const box = el?.closest('[data-drop], form:has(input[type=file]:not(:disabled)), label:has(input[type=file]:not(:disabled))');
  if (!box || box.matches('[data-intake]') || box.closest('[data-intake]')) return null;
  const field = box.querySelector<HTMLInputElement>('input[type=file]:not(:disabled)');
  return field && { box, field };
}
const fits = (file: File, accept: string) => !accept || accept.split(',').some((a) => { const t = a.trim().toLowerCase(); return t.endsWith('/*') ? file.type.startsWith(t.slice(0, -1)) : t.startsWith('.') ? file.name.toLowerCase().endsWith(t) : file.type === t; });
const current = () => (location.pathname.startsWith('/work/') ? new URL(location.href).searchParams.get('id') ?? '' : '');

let serial = 0;
export function Intake() {
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [papers, setPapers] = useState<Paper[]>([]);
  const [options, setOptions] = useState<IntakeOptions | null>(null);
  const [checked, setChecked] = useState(false);
  const [masking, setMasking] = useState<number | null>(null);
  const [toast, setToast] = useState('');
  const change = (key: number, next: Partial<Paper>) => setPapers((all) => all.map((p) => (p.key === key ? { ...p, ...next } : p)));

  /** 읽은 내용으로 칸을 채우고 이을 업무를 고른다. 보고 있던 업무에 놓았으면 그 업무를 먼저 본다. */
  const fill = (reading: Reading, name: string, text: string, opts: IntakeOptions, here: string): Partial<Paper> => {
    const own = opts.targets.find((t) => t.id === here);
    const known = own ? { ...reading, menu: own.menu, elsewhere: undefined } : reading;
    const found = own ?? matchTargets(known, name, opts.targets, opts.today, text)[0];
    const menu = known.menu ?? found?.menu ?? '';
    const how: How = found && isClosed(found) ? 'attach' : menu && canFinish(menu as RegisterKey) ? (known.done || (own && !reading.kind) ? 'done' : 'progress') : 'attach';
    return { reading: known, text, menu, target: found?.id ?? (menu && canMake(menu as RegisterKey) ? 'new' : ''), title: known.title, amount: known.amount ? known.amount.toLocaleString('ko-KR') : '', on: known.on ?? opts.today, type: known.type ?? '', period: known.period ?? '', car: known.car ?? '', how };
  };
  const read = async (key: number, file: File, here: string, opts: Promise<IntakeOptions | null>) => {
    let doc: Opened | undefined;
    try {
      doc = await (await import('@/lib/mask/open')).openFile(file);
      change(key, { doc });
    } catch { change(key, { state: 'broken', note: '이 파일은 열 수 없습니다. 암호가 걸렸거나 깨진 파일인지 확인해 주세요.' }); return; }
    let text = '';
    let note = '';
    try { text = await (await import('@/lib/ocr')).readDoc(doc); } catch { note = '글자를 읽지 못했습니다. 아래 칸을 직접 골라 주세요.'; }
    const ready = await opts;
    if (!ready) { change(key, { state: 'broken', note: '업무 목록을 불러오지 못했습니다. 창을 닫고 다시 놓아 주세요.' }); return; }
    change(key, { state: 'ready', note, ...fill(readText(text, file.name, ready.today, ready.cars), file.name, text, ready, here) });
  };
  const add = (files: File[]) => {
    const good = files.filter((f) => ACCEPT.test(f.name) && f.size > 0 && f.size <= 20 * 1024 * 1024);
    if (good.length < files.length) setToast('PDF와 사진(PNG, JPG, WebP), 20MB까지만 넣을 수 있어 나머지는 뺐습니다. 한글·엑셀 파일은 PDF로 저장해서 놓아 주세요.');
    if (!good.length) return;
    const here = current();
    const opts = intakeOptions().catch(() => null);
    void opts.then(setOptions);
    const made = good.slice(0, 20).map((file): Paper => ({ key: (serial += 1), file, url: URL.createObjectURL(file), state: 'reading', note: '', text: '', menu: '', target: '', title: '', amount: '', on: '', type: '', period: '', car: '', how: 'attach' }));
    setPapers((all) => [...all.filter((p) => p.state !== 'saved'), ...made]);
    setChecked(false);
    if (!dialog.current?.open) dialog.current?.showModal();
    for (const p of made) void read(p.key, p.file, here, opts);
  };
  const close = () => {
    dialog.current?.close();
    for (const p of papers) { p.doc?.close(); URL.revokeObjectURL(p.url); }
    setPapers([]);
  };

  const onDrop = useEffectEvent((e: DragEvent) => {
    if (!hasFiles(e)) return;
    e.preventDefault();
    setDragging(false);
    const files = [...(e.dataTransfer?.files ?? [])];
    const zone = dialog.current?.open ? null : zoneOf(e.target);
    if (!zone) { if (!document.querySelector('dialog[open]') || dialog.current?.open) add(files); return; }
    const ok = files.filter((f) => fits(f, zone.field.accept));
    if (!ok.length) { setToast('이 칸에는 넣을 수 없는 종류의 파일입니다.'); return; }
    if (!zone.field.multiple && files.length > 1) setToast('이 칸에는 한 개만 들어갑니다. 첫 번째 파일을 넣었습니다.');
    const transfer = new DataTransfer();
    for (const f of zone.field.multiple ? ok : ok.slice(0, 1)) transfer.items.add(f);
    zone.field.files = transfer.files;
    zone.field.dispatchEvent(new Event('change', { bubbles: true }));
  });
  useEffect(() => {
    let lit: Element | null = null;
    let away: ReturnType<typeof setTimeout>;
    const light = (box: Element | null) => { if (box === lit) return; lit?.removeAttribute('data-over'); lit = box; lit?.setAttribute('data-over', ''); };
    const over = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      setDragging(true);
      light(zoneOf(e.target)?.box ?? null);
      // 창 밖으로 나가면 dragover가 멈춘다.
      clearTimeout(away);
      away = setTimeout(() => { setDragging(false); light(null); }, 400);
    };
    const drop = (e: DragEvent) => { clearTimeout(away); light(null); onDrop(e); };
    window.addEventListener('dragover', over);
    window.addEventListener('drop', drop);
    return () => { clearTimeout(away); window.removeEventListener('dragover', over); window.removeEventListener('drop', drop); };
  }, []);
  useEffect(() => { const pick = () => picker.current?.click(); window.addEventListener('intake-pick', pick); return () => window.removeEventListener('intake-pick', pick); }, []);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 6000); return () => clearTimeout(t); }, [toast]);

  const askAi = async (p: Paper) => {
    if (!p.doc || !options) return;
    change(p.key, { state: 'reading', note: 'AI가 읽는 중…' });
    const form = new FormData();
    for (let i = 0; i < Math.min(2, p.doc.pages); i += 1) {
      const canvas = await p.doc.draw(i, 1500);
      form.append('page', await new Promise<Blob>((ok, bad) => canvas.toBlob((b) => (b ? ok(b) : bad(new Error('jpeg'))), 'image/jpeg', 0.85)), `${i}.jpg`);
    }
    const result = await aiRead(form).catch(() => ({ ok: false as const, message: 'AI에 연결하지 못했습니다.' }));
    change(p.key, { state: 'ready', note: result.ok ? 'AI가 다시 읽었습니다. 맞는지 확인하세요.' : result.message, ...(result.ok && fill({ ...result.reading, resident: p.reading?.resident ?? false }, p.file.name, p.text, options, '')) });
  };
  const waiting = papers.filter((p) => p.state === 'ready' && !p.reading?.elsewhere);
  const save = async () => {
    for (const p of waiting) {
      change(p.key, { state: 'saving', note: '' });
      const form = new FormData();
      form.set('file', p.file);
      form.set('masked', 'on');
      for (const k of ['menu', 'target', 'title', 'amount', 'on', 'type', 'period', 'car', 'how'] as const) form.set(k, p[k]);
      const result = await fileIn(form).catch(() => ({ ok: false as const, message: '저장하지 못했습니다. ERP가 켜져 있는지 확인하고 다시 눌러 주세요.' }));
      change(p.key, result.ok ? { state: 'saved', note: result.message, href: result.href } : { state: 'ready', note: result.message });
    }
  };
  const busy = papers.some((p) => p.state === 'reading' || p.state === 'saving');
  const blocked = waiting.some((p) => p.reading?.resident);
  const maskPaper = papers.find((p) => p.key === masking);

  return (
    <>
      <button type="button" onClick={() => picker.current?.click()} title="사진이나 PDF를 화면 아무 데나 끌어다 놓아도 됩니다" className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium text-stone-700 hover:bg-stone-100 sm:border sm:border-stone-200 sm:px-3">
        <FileUp aria-hidden className="size-4" /><span className="sr-only sm:not-sr-only">서류 넣기</span></button>
      <input ref={picker} type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.webp" aria-label="넣을 서류" className="hidden" onChange={(e) => { add([...(e.target.files ?? [])]); e.target.value = ''; }} />
      {dragging && <div role="status" className="pointer-events-none fixed inset-x-0 bottom-6 z-50 mx-auto w-fit max-w-[90vw] rounded-2xl bg-stone-900 px-6 py-4 text-center text-sm text-white shadow-xl"><strong className="block text-base">여기에 놓으세요</strong>서류를 읽어 알맞은 업무에 넣습니다. 주황 테두리 칸에 놓으면 그 칸에 들어갑니다.</div>}
      {toast && <div role="alert" className="fixed inset-x-0 bottom-6 z-50 mx-auto w-fit max-w-[90vw] rounded-2xl bg-stone-900 px-5 py-3 text-sm text-white shadow-xl">{toast}</div>}
      <dialog ref={dialog} aria-label="서류 넣기" onCancel={(e) => { e.preventDefault(); if (!busy) close(); }} className="m-auto max-h-[92dvh] w-[60rem] max-w-[calc(100vw-1.5rem)] flex-col rounded-2xl bg-white text-stone-900 shadow-xl backdrop:bg-black/40 open:flex">
        <div className="flex min-h-14 shrink-0 items-center justify-between gap-3 border-b border-stone-200 pl-5 pr-2"><div><h2 className="font-bold">서류 넣기</h2></div>
          <button type="button" aria-label="닫기" onClick={close} className="grid size-10 place-items-center rounded-xl hover:bg-stone-100"><X aria-hidden className="size-5" /></button></div>
        <ul className="min-h-0 flex-1 divide-y divide-stone-200 overflow-y-auto">
          {papers.map((p) => <PaperRow key={p.key} p={p} options={options} onChange={(next) => change(p.key, next)} onAi={() => void askAi(p)} onMask={() => setMasking(p.key)} onRemove={() => setPapers((all) => all.filter((x) => x.key !== p.key))} onGo={close} />)}
        </ul>
        <div className="shrink-0 space-y-2 border-t border-stone-200 px-5 py-3 text-sm">
          {waiting.length > 0 && <label className="flex items-start gap-2"><input type="checkbox" checked={checked} onChange={(e) => setChecked(e.target.checked)} className="mt-0.5 size-5 shrink-0 accent-orange-600" /><span>읽은 내용이 맞고, 파일에 주민등록번호가 보이지 않는 것을 <strong>직접 확인했습니다</strong>.</span></label>}
          {blocked && <p role="alert" className="text-red-700">주민등록번호로 보이는 글자가 있는 파일은 가린 뒤에 넣을 수 있습니다.</p>}
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-xs text-stone-500">글자는 이 PC 안에서 읽습니다. 파일을 밖으로 보내지 않습니다.</p>
            <div className="flex gap-2"><button type="button" onClick={() => picker.current?.click()} className={secondaryButton}>파일 더 넣기</button>
              {waiting.length || busy ? <button type="button" disabled={busy || !checked || blocked || waiting.some((p) => !p.menu || !p.target || (p.menu === 'car-care' && p.target === 'new' && (!p.car || !p.type)))} onClick={() => void save()} className={primaryButton}>{busy ? '처리 중…' : `${waiting.length}건 저장`}</button> : <button type="button" onClick={close} className={primaryButton}>닫기</button>}</div></div>
        </div>
      </dialog>
      {maskPaper?.doc && <MaskEditor doc={maskPaper.doc} onClose={() => setMasking(null)} onDone={async (boxes) => {
        const file = await maskPaper.doc!.save(boxes);
        maskPaper.doc!.close();
        URL.revokeObjectURL(maskPaper.url);
        const doc = await (await import('@/lib/mask/open')).openFile(file);
        // 가린 파일을 다시 읽어 번호가 남지 않았는지 본다.
        const left = hasResidentNo(await (await import('@/lib/ocr')).readDoc(doc).catch(() => ''));
        change(maskPaper.key, { file, doc, url: URL.createObjectURL(file), reading: { ...maskPaper.reading!, resident: left }, note: left ? '번호가 아직 보입니다. 다시 가려 주세요.' : '가린 파일로 바꿨습니다.' });
        setChecked(false);
        setMasking(null);
      }} />}
    </>
  );
}

const label = 'block space-y-1 text-sm font-medium';
function PaperRow({ p, options, onChange, onAi, onMask, onRemove, onGo }: { p: Paper; options: IntakeOptions | null; onChange: (next: Partial<Paper>) => void; onAi: () => void; onMask: () => void; onRemove: () => void; onGo: () => void }) {
  const pdf = /\.pdf$/i.test(p.file.name);
  const menu = p.menu as RegisterKey | '';
  const register = menu ? findRegister(menu) : undefined;
  const mine = options?.targets.filter((t) => t.menu === menu).sort((a, b) => Number(isClosed(a)) - Number(isClosed(b)) || (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999')) ?? [];
  const target = mine.find((t) => t.id === p.target);
  const closed = Boolean(target && isClosed(target));
  const has = (key: string) => register?.fields.some((f) => f.key === key);
  const pickMenu = (value: string) => {
    const next = value as RegisterKey;
    const found = options && value ? matchTargets({ ...p.reading!, menu: next }, p.file.name, options.targets, options.today, p.text)[0] : undefined;
    onChange({ menu: value, target: found?.id ?? (value && canMake(next) ? 'new' : ''), how: found && isClosed(found) ? 'attach' : value && canFinish(next) ? (p.reading?.done ? 'done' : 'progress') : 'attach' });
  };
  return (
    <li aria-label={p.file.name} className="grid gap-4 p-5 md:grid-cols-[15rem_minmax(0,1fr)]">
      <a href={p.url} target="_blank" title="크게 보기" className="block h-56 overflow-hidden rounded-xl border border-stone-200 bg-stone-50">
        {pdf ? <iframe src={`${p.url}#toolbar=0&view=FitH`} title={`${p.file.name} 미리보기`} className="pointer-events-none h-full w-full" />
          // eslint-disable-next-line @next/next/no-img-element
          : <img src={p.url} alt={`${p.file.name} 미리보기`} className="h-full w-full object-contain" />}
      </a>
      <div className="min-w-0 space-y-3">
        <div className="flex items-start justify-between gap-3"><p className="min-w-0"><span className="block truncate text-xs text-stone-500">{p.file.name}</span>
          <strong className="text-base">{p.state === 'reading' ? '읽는 중…' : p.state === 'saved' ? '저장했습니다' : p.reading?.kind || (p.state === 'broken' ? '열 수 없는 파일' : '무엇인지 모르겠습니다. 목록을 골라 주세요.')}</strong></p>
          {!['reading', 'saving', 'saved'].includes(p.state) && <button type="button" onClick={onRemove} className="inline-flex min-h-9 shrink-0 items-center text-sm text-stone-600 hover:underline">빼기</button>}</div>
        {p.note && <p role="status" className={`text-sm ${p.state === 'saved' ? 'text-green-700' : p.state === 'broken' ? 'text-red-700' : 'text-orange-800'}`}>{p.note}{p.href && <> <Link href={p.href} onClick={onGo} className="ml-1 font-medium underline">열기</Link></>}</p>}
        {p.reading?.elsewhere && p.state === 'ready' && <p className="rounded-xl bg-orange-50 px-3 py-2 text-sm">{p.reading.elsewhere.why} <Link href={p.reading.elsewhere.href} onClick={onGo} className="font-medium text-orange-700 underline">{p.reading.elsewhere.label} 열기</Link></p>}
        {p.reading?.resident && p.state === 'ready' && <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">주민등록번호로 보이는 글자가 있습니다.<button type="button" onClick={onMask} className={secondaryButton}>가리기</button></div>}
        {(p.state === 'ready' || p.state === 'saving') && !p.reading?.elsewhere && (
          <fieldset disabled={p.state === 'saving'} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className={label}><span>들어갈 목록</span><select value={p.menu} onChange={(e) => pickMenu(e.target.value)} className={input}><option value="">고르세요</option>{MENUS.map((g) => <optgroup key={g.id} label={g.label}>{g.list.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</optgroup>)}</select></label>
            <label className={label}><span>어느 업무</span><select value={p.target} onChange={(e) => { const t = mine.find((x) => x.id === e.target.value); onChange({ target: e.target.value, ...(t && isClosed(t) ? { how: 'attach' as const } : {}) }); }} className={input}>
              {!p.target && <option value="">고르세요</option>}{menu && canMake(menu) && <option value="new">새로 만들기</option>}
              {mine.map((t) => <option key={t.id} value={t.id}>{t.title}{isClosed(t) ? ' (완료됨)' : t.due_on ? ` (${t.due_on})` : ''}{t.files ? ` · 파일 ${t.files}` : ''}</option>)}</select></label>
            {p.target === 'new' && <label className={`${label} sm:col-span-2`}><span>업무 이름</span><input value={p.title} maxLength={200} onChange={(e) => onChange({ title: e.target.value })} className={input} /></label>}
            {menu === 'car-care' && p.target === 'new' && <><label className={label}><span>차량</span><select value={p.car} onChange={(e) => onChange({ car: e.target.value })} className={input}><option value="">고르세요</option>{options?.cars.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
              <label className={label}><span>구분</span><select value={p.type} onChange={(e) => onChange({ type: e.target.value })} className={input}><option value="">고르세요</option>{CARE_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label></>}
            {menu === 'taxes' && <><label className={label}><span>세금 종류</span><select value={p.type} onChange={(e) => onChange({ type: e.target.value })} className={input}><option value="">모름</option>{TAX_TYPES.map((t) => <option key={t}>{t}</option>)}</select></label>
              <label className={label}><span>귀속 기간</span><input value={p.period} maxLength={100} onChange={(e) => onChange({ period: e.target.value })} className={input} /></label></>}
            {has('amount') && <label className={label}><span>금액(원)</span><input value={p.amount} inputMode="numeric" onChange={(e) => onChange({ amount: e.target.value })} className={input} /></label>}
            <label className={label}><span>{p.how === 'done' ? '끝낸 날(낸 날)' : '날짜'}</span><input type="date" value={p.on} max={p.how === 'done' ? options?.today : undefined} onChange={(e) => onChange({ on: e.target.value })} className={input} /></label>
            {menu && <div role="radiogroup" aria-label="처리" className="flex flex-wrap gap-2 sm:col-span-2">
              {([['done', '완료 처리'], ['progress', '진행 중으로'], ['attach', '파일만 붙이기']] as const).filter(([k]) => k === 'attach' || (!closed && register?.kind === 'task' && (k === 'progress' || canFinish(menu)))).map(([k, name]) => (
                <label key={k} className={`inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-xl border px-3 text-sm ${p.how === k ? 'border-orange-600 bg-orange-50 font-semibold text-orange-800' : 'border-stone-300'}`}><input type="radio" name={`how-${p.key}`} checked={p.how === k} onChange={() => onChange({ how: k })} className="accent-orange-600" />{name}</label>))}
              {register?.kind === 'task' && !canFinish(menu) && <p className="self-center text-xs text-stone-600">결과를 골라야 끝나는 점검이라, 파일을 붙인 뒤 그 기록에서 완료합니다.</p>}
            </div>}
          </fieldset>
        )}
        {options?.ai && p.state === 'ready' && p.doc && <button type="button" onClick={onAi} title="서류 그림이 AI 회사(Anthropic)로 전송되고 사용료가 조금 듭니다" className="text-sm font-medium text-orange-700 underline">잘못 읽었으면 AI로 다시 읽기 (서류가 외부로 전송되고 사용료가 듭니다)</button>}
      </div>
    </li>
  );
}
