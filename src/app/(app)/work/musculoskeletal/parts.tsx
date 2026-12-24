'use client';

import { X } from 'lucide-react';
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { input, secondaryButton } from '@/components/ui/styles';
import { PART_KEYS, PARTS, type Part } from '@/config/msk';
import type { Mark, Photo } from '@/lib/msk';
import { photoSvg } from '@/lib/msk-figures';
import { readyPhoto } from '@/lib/msk-form';
import { addPhoto } from './actions';

export const label = 'block space-y-1.5 text-sm font-medium';
export const Text = ({ name, value, onChange, hint, type = 'text', max = 200, list }: { name: string; value: string; onChange: (v: string) => void; hint?: string; type?: string; max?: number; list?: string }) => (
  <label className={label}><span>{name}</span><input type={type} value={value} maxLength={type === 'date' ? undefined : max} placeholder={hint} list={list} onChange={(e) => onChange(e.target.value)} className={input} /></label>
);
export const Long = ({ name, value, onChange, rows = 4, max = 1000, hint }: { name: string; value: string; onChange: (v: string) => void; rows?: number; max?: number; hint?: string }) => (
  <label className={label}><span>{name}</span><textarea value={value} rows={rows} maxLength={max} placeholder={hint} onChange={(e) => onChange(e.target.value)} className={`${input} py-2.5 leading-relaxed`} /></label>
);
export const Num = ({ name, value, onChange, max = 999, unit }: { name: string; value: number; onChange: (v: number) => void; max?: number; unit?: string }) => (
  <label className={label}><span>{name}</span><span className="flex items-center gap-2"><input inputMode="numeric" value={value || ''} onChange={(e) => onChange(Math.min(max, Number(e.target.value.replace(/\D/g, '')) || 0))} className={input} />{unit && <span className="shrink-0 font-normal text-stone-600">{unit}</span>}</span></label>
);
/** 하나만 고르는 단추 줄. */
export function Pick<T extends string | number>({ name, value, options, onChange, hidden = false }: { name: string; value: T | null; options: { value: T; label: ReactNode }[]; onChange: (v: T) => void; hidden?: boolean }) {
  return (
    <fieldset className="min-w-0"><legend className={hidden ? 'sr-only' : 'mb-1.5 text-sm font-medium'}>{name}</legend>
      <div className="flex flex-wrap gap-1.5">{options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)} className={`min-h-9 rounded-lg border px-3 py-1 text-left text-sm ${value === o.value ? 'border-orange-600 bg-orange-50 font-semibold text-orange-800' : 'border-stone-300 bg-white hover:bg-stone-50'}`}>{o.label}</button>
      ))}</div>
    </fieldset>
  );
}
export const Check = ({ on, onChange, children }: { on: boolean; onChange: (v: boolean) => void; children: ReactNode }) => (
  <label className="flex min-h-9 items-center gap-2 text-sm"><input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="size-5 shrink-0 accent-orange-600" />{children}</label>
);

/** 사진 고르기. 고르면 줄여서 바로 올린다. */
export function PhotoButton({ survey, text, onAdd }: { survey: string; text: string; onAdd: (p: { file: string; w: number; h: number }) => void }) {
  const [state, setState] = useState<{ busy: boolean; error?: string }>({ busy: false });
  const add = async (file?: File) => {
    if (!file) return;
    setState({ busy: true });
    try {
      const ready = await readyPhoto(file);
      const form = new FormData();
      form.set('survey', survey);
      form.set('file', ready.file);
      const saved = await addPhoto(form);
      if (saved.ok) onAdd({ file: saved.id, w: ready.w, h: ready.h });
      setState({ busy: false, error: saved.ok ? undefined : saved.message });
    } catch { setState({ busy: false, error: '이 사진은 열 수 없습니다. 아이폰 사진(HEIC)은 JPG로 바꿔서 올려 주세요.' }); }
  };
  return (
    <span className="relative inline-block">
      <label className={`${secondaryButton} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange-700`}>{state.busy ? '올리는 중…' : text}
        <input type="file" accept="image/*" disabled={state.busy} className="sr-only" onChange={(e) => { void add(e.target.files?.[0]); e.target.value = ''; }} /></label>
      {state.error && <span role="alert" className="mt-1 block text-sm text-red-700">{state.error}</span>}
    </span>
  );
}

const NEAR = 0.05;
/** 사진 위에 부담 부위를 표시한다. 사진 파일은 그대로 두고 자리만 저장한다. */
export function MarkPhoto({ photo, onChange, onRemove }: { photo: Photo; onChange: (marks: Mark[]) => void; onRemove: () => void }) {
  const [part, setPart] = useState<Part>('back');
  const [moving, setMoving] = useState<number | null>(null);
  const box = useRef<HTMLDivElement>(null);
  const at = (e: PointerEvent) => { const r = box.current!.getBoundingClientRect(); return { x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)) }; };
  const down = (e: PointerEvent) => {
    const p = at(e);
    const shape = photo.h / photo.w;
    const near = photo.marks.map((m, i) => ({ i, far: Math.hypot(m.x - p.x, (m.y - p.y) * shape) })).sort((a, b) => a.far - b.far)[0];
    if (near && near.far < NEAR) setMoving(near.i);
    else if (photo.marks.length < 8) { onChange([...photo.marks, { part, ...p }]); setMoving(photo.marks.length); }
    e.currentTarget.setPointerCapture(e.pointerId);
  };
  return (
    <div className="space-y-2">
      <Pick name="표시할 부위를 고르고 사진을 누르세요" value={part} onChange={setPart} options={PART_KEYS.map((p) => ({ value: p, label: PARTS[p] }))} />
      <div ref={box} role="application" aria-label="부담 부위 표시" onPointerDown={down} onPointerMove={(e) => { if (moving !== null) onChange(photo.marks.map((m, i) => (i === moving ? { ...m, ...at(e) } : m))); }} onPointerUp={() => setMoving(null)} onPointerCancel={() => setMoving(null)}
        className="w-full cursor-crosshair touch-none select-none overflow-hidden rounded-xl border border-stone-200 bg-stone-100 [&_svg]:block [&_svg]:size-full" style={{ aspectRatio: `${photo.w} / ${photo.h}`, maxWidth: `${(photo.w / photo.h) * 28}rem` }} dangerouslySetInnerHTML={{ __html: photoSvg(photo) }} />
      <div className="flex flex-wrap items-center gap-1.5 text-sm">
        {photo.marks.map((m, i) => <button key={i} type="button" onClick={() => onChange(photo.marks.filter((_, k) => k !== i))} className="inline-flex min-h-9 items-center gap-1 rounded-full bg-red-50 px-3 text-red-800 hover:bg-red-100">{i + 1} {PARTS[m.part]}<X aria-label="표시 지우기" className="size-4" /></button>)}
        <button type="button" onClick={() => { if (confirm('이 사진을 뺄까요?')) onRemove(); }} className="ml-auto min-h-9 px-2 text-stone-600 hover:underline">사진 빼기</button>
      </div>
      <p className="text-xs text-stone-500">동그라미를 끌면 자리를 옮길 수 있습니다. 사진 자체는 바뀌지 않습니다.</p>
    </div>
  );
}
