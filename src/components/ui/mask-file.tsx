'use client';

import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState, type PointerEvent } from 'react';
import { toBox, type Box } from '@/lib/mask/boxes';
import type { Boxes, Opened } from '@/lib/mask/open';
import { primaryButton, secondaryButton } from './styles';

const DRAW_WIDTH = 1600;
const count = (boxes: Boxes) => Object.values(boxes).reduce((n, list) => n + list.length, 0);

/**
 * 서류 파일을 고르는 칸. 올리기 전에 마우스로 네모를 그려 주민등록번호를 가릴 수 있다.
 * 가리면 고른 파일이 가린 새 파일로 바뀌고, 그 파일만 서버로 간다.
 */
export function MaskFileInput({ label, required = true }: { label: string; required?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const check = useRef<HTMLInputElement>(null);
  const made = useRef<File | null>(null); // 가려서 만든 파일
  const turn = useRef(0); // 여는 동안 다른 파일을 고르면 앞의 것은 버린다
  const [doc, setDoc] = useState<Opened | null>(null);
  const [state, setState] = useState<'empty' | 'opening' | 'ready' | 'broken' | 'masked'>('empty');
  const [masked, setMasked] = useState(0);
  const [editing, setEditing] = useState(false);

  useEffect(() => () => doc?.close(), [doc]);

  const pick = async (file: File | undefined) => {
    const mine = (turn.current += 1);
    if (check.current) check.current.checked = false; // 파일이 바뀌면 다시 확인받는다
    setDoc(null);
    if (!file) { setState('empty'); return; }
    setState('opening');
    try {
      const opened = await (await import('@/lib/mask/open')).openFile(file);
      if (turn.current !== mine) { opened.close(); return; }
      setDoc(opened);
      setState('ready');
    } catch { if (turn.current === mine) setState('broken'); }
  };
  const done = async (boxes: Boxes) => {
    const file = await doc!.save(boxes);
    const transfer = new DataTransfer();
    transfer.items.add(file);
    input.current!.files = transfer.files;
    made.current = input.current!.files[0];
    if (check.current) check.current.checked = false;
    setMasked(count(boxes));
    setEditing(false);
    setDoc(null);
    setState('masked');
  };
  // 화면이 준비되기 전에 고른 파일, 다른 메뉴에 다녀온 사이 닫힌 파일도 다시 살펴본다.
  const look = useEffectEvent(() => {
    const file = input.current?.files?.[0];
    if (file && file !== made.current) void pick(file);
  });
  useEffect(() => { look(); }, []);
  const found = doc ? count(doc.found) : 0;

  return (
    <div className="space-y-2 text-sm">
      <label className="block space-y-1.5 font-medium"><span>{label} <span className="font-normal text-stone-500">끌어다 놓아도 됩니다</span></span>
        <input ref={input} name="file" type="file" required={required} accept=".pdf,.png,.jpg,.jpeg,.webp" onChange={(e) => void pick(e.target.files?.[0])}
          title="파일을 여기로 끌어다 놓아도 됩니다" className="block w-full text-sm font-normal file:mr-3 file:min-h-10 file:rounded-xl file:border-0 file:bg-stone-100 file:px-4 file:font-medium" />
      </label>
      <div aria-live="polite">
        {state === 'opening' && <p className="text-stone-600">파일을 살펴보는 중…</p>}
        {state === 'broken' && <p className="rounded-xl bg-amber-50 px-3 py-2 text-amber-900">이 파일은 여기서 열어 볼 수 없어 가리기를 쓸 수 없습니다. 암호가 걸린 PDF라면 암호를 푼 파일을 골라 주세요.</p>}
        {state === 'masked' && <p className="rounded-xl bg-green-50 px-3 py-2 text-green-800">{masked}곳을 가린 파일로 바꿨습니다. 이 파일이 올라갑니다.</p>}
        {state === 'ready' && doc && (
          <div className={`space-y-2 rounded-xl px-3 py-2 ${found ? 'bg-red-50 text-red-800' : 'bg-stone-100 text-stone-700'}`}>
            <p>{found ? `주민등록번호로 보이는 곳을 ${found}개 찾았습니다. 가리기를 누르면 미리 표시되어 있습니다.`
              : doc.readable ? '주민등록번호로 보이는 글자는 찾지 못했습니다. 그림으로 들어간 번호는 찾지 못하니 눈으로도 확인해 주세요.'
                : '사진이나 스캔한 파일은 번호를 자동으로 찾지 못합니다. 열어서 눈으로 확인하고 가려 주세요.'}</p>
            <button type="button" onClick={() => setEditing(true)} className={found ? primaryButton : secondaryButton}>주민등록번호 가리기</button>
          </div>
        )}
      </div>
      <label className={`flex items-start gap-2 ${!required && state === 'empty' ? 'hidden' : ''}`}><input ref={check} type="checkbox" name="masked" data-no-draft className="mt-0.5 size-5 shrink-0 accent-orange-600" />
        <span>파일에 주민등록번호가 없거나 가려져 있는 것을 <strong>직접 확인했습니다</strong>. 체크한다고 자동으로 가려지지는 않습니다.</span></label>
      {editing && doc && <MaskEditor doc={doc} onDone={done} onClose={() => setEditing(false)} />}
    </div>
  );
}

export function MaskEditor({ doc, onDone, onClose }: { doc: Opened; onDone: (boxes: Boxes) => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const [boxes, setBoxes] = useState<Boxes>(doc.found);
  // 번호를 찾은 쪽부터 보여준다.
  const [page, setPage] = useState(Number(Object.keys(doc.found)[0] ?? 0));
  const [drawing, setDrawing] = useState<Box | null>(null);
  const [drawn, setDrawn] = useState(-1);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const list = boxes[page] ?? [];
  const total = count(boxes);

  useEffect(() => { dialog.current?.showModal(); }, []);
  useEffect(() => {
    let stale = false;
    doc.draw(page, DRAW_WIDTH).then((canvas) => {
      if (stale) return;
      canvas.className = 'block h-auto w-full';
      holder.current?.replaceChildren(canvas);
      setDrawn(page);
    }, () => { if (!stale) setError('이 쪽을 그리지 못했습니다. 다른 파일로 다시 해 보세요.'); });
    return () => { stale = true; };
  }, [doc, page]);

  const at = (e: PointerEvent<HTMLElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height }; };
  const change = (next: Box[]) => setBoxes((all) => ({ ...all, [page]: next }));
  const save = async () => {
    setSaving(true);
    setError('');
    try { await onDone(boxes); } catch { setError('가린 파일을 만들지 못했습니다. 다시 시도해 주세요.'); setSaving(false); }
  };
  const place = (b: Box) => ({ left: `${b.x * 100}%`, top: `${b.y * 100}%`, width: `${b.w * 100}%`, height: `${b.h * 100}%` });

  return (
    <dialog ref={dialog} aria-label="주민등록번호 가리기" onCancel={(e) => { e.preventDefault(); if (!saving) onClose(); }} className="m-0 h-dvh max-h-none w-screen max-w-none bg-stone-100 p-0 backdrop:bg-black/50">
      <div className="flex h-full flex-col">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-stone-200 bg-white px-4 py-2.5">
          <div className="min-w-0 flex-1 basis-64"><h2 className="font-bold">주민등록번호 가리기</h2><p className="text-sm text-stone-600">가릴 곳을 마우스로 끌어 네모를 그리세요. 잘못 그렸으면 네모의 X를 누릅니다.</p></div>
          {doc.pages > 1 && (
            <div className="flex items-center gap-1">
              <button type="button" aria-label="앞쪽" disabled={page === 0} onClick={() => setPage(page - 1)} className="grid size-10 place-items-center rounded-xl border border-stone-300 bg-white disabled:opacity-40"><ChevronLeft aria-hidden className="size-5" /></button>
              <p className="min-w-20 text-center text-sm tabular-nums">{page + 1} / {doc.pages}쪽</p>
              <button type="button" aria-label="다음 쪽" disabled={page === doc.pages - 1} onClick={() => setPage(page + 1)} className="grid size-10 place-items-center rounded-xl border border-stone-300 bg-white disabled:opacity-40"><ChevronRight aria-hidden className="size-5" /></button>
            </div>
          )}
          <div className="flex gap-2">
            <button type="button" disabled={saving} onClick={onClose} className={secondaryButton}>취소</button>
            <button type="button" disabled={saving || total === 0} onClick={() => void save()} className={primaryButton}>{saving ? '만드는 중…' : total ? `${total}곳 가리고 완료` : '가릴 곳을 그리세요'}</button>
          </div>
          {error && <p role="alert" className="basis-full text-sm text-red-700">{error}</p>}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
          <div data-part="sheet" className="relative mx-auto w-full max-w-4xl cursor-crosshair touch-pinch-zoom select-none bg-white shadow"
            onPointerDown={(e) => { if (e.button !== 0 || drawn !== page || (e.target as HTMLElement).closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e); }}
            onPointerMove={(e) => { if (start.current) setDrawing(toBox(start.current, at(e))); }}
            onPointerUp={(e) => { const box = start.current && toBox(start.current, at(e)); start.current = null; setDrawing(null); if (box) change([...list, box]); }}
            onPointerCancel={() => { start.current = null; setDrawing(null); }}>
            <div ref={holder} className={drawn === page ? '' : 'invisible min-h-96'} />
            {drawn !== page && <p className="absolute inset-x-0 top-20 text-center text-sm text-stone-600">불러오는 중…</p>}
            {drawn === page && list.map((b, i) => (
              <div key={i} data-part="box" className="absolute bg-black" style={place(b)}>
                <button type="button" aria-label={`${i + 1}번 네모 지우기`} onClick={() => change(list.filter((_, n) => n !== i))} className="absolute -right-3 -top-3 grid size-6 cursor-pointer place-items-center rounded-full border-2 border-white bg-red-600 text-white"><X aria-hidden className="size-3.5" /></button>
              </div>
            ))}
            {drawing && <div className="absolute bg-black/60" style={place(drawing)} />}
          </div>
        </div>
      </div>
    </dialog>
  );
}
