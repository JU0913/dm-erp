'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

// 적다가 다른 화면으로 가도 내용이 남게 한다. 이 브라우저 탭에만 두고, 저장하거나 로그아웃하거나 탭을 닫으면 없어진다.
const PREFIX = 'draft:';
type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
const isBox = (f: Field): f is HTMLInputElement => f instanceof HTMLInputElement && (f.type === 'checkbox' || f.type === 'radio');
const fields = (form: HTMLFormElement) => ([...form.elements] as Field[]).filter((f) => f.name && !('noDraft' in f.dataset) && !['hidden', 'file', 'submit', 'button', 'fieldset'].includes(f.type));
const read = (form: HTMLFormElement) => fields(form).map((f): [string, string] => [f.name, isBox(f) ? String(f.checked) : f.value]);
/** React가 관리하는 칸에도 값이 들어가도록 사람이 적은 것처럼 바꾼다. */
function write(field: Field, value: string) {
  if (isBox(field)) { if (String(field.checked) !== value) field.click(); return; }
  const proto = field instanceof HTMLTextAreaElement ? HTMLTextAreaElement : field instanceof HTMLSelectElement ? HTMLSelectElement : HTMLInputElement;
  Object.getOwnPropertyDescriptor(proto.prototype, 'value')!.set!.call(field, value);
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
}
const store = {
  get(key: string) { try { return sessionStorage.getItem(key); } catch { return null; } },
  set(key: string, value: string) { try { sessionStorage.setItem(key, value); } catch { /* 저장 공간이 없으면 넘어간다. */ } },
  drop(key: string) { try { sessionStorage.removeItem(key); } catch { /* 위와 같다. */ } },
};
export function clearDrafts() {
  try { for (const key of Object.keys(sessionStorage)) if (key.startsWith(PREFIX)) sessionStorage.removeItem(key); } catch { /* 위와 같다. */ }
}

export function useDraft(ref: RefObject<HTMLFormElement | null>, name: string) {
  const key = useRef('');
  const sent = useRef(false);
  const filled = useRef(false);
  const [restored, setRestored] = useState(false);

  useEffect(() => {
    const form = ref.current;
    if (!form) return;
    // 저장을 마치고 다시 온 폼은 비운다. 화면을 숨겨 두었다가 다시 보여주는 경우에도 이 자리를 지난다.
    if (sent.current) { form.reset(); sent.current = false; }
    const url = new URL(window.location.href);
    url.searchParams.delete('q');
    const ids = [...form.querySelectorAll<HTMLInputElement>('input[type=hidden][name]')].map((h) => `${h.name}=${h.value}`).join('&').slice(0, 200);
    key.current = `${PREFIX}${url.pathname}${url.search}|${name}|${ids}`;
    const saved = store.get(key.current);
    let changed = false;
    if (saved) {
      const values = JSON.parse(saved) as [string, string][];
      const now = fields(form);
      // 칸 구성이 달라졌으면 이름과 순서가 맞는 것만 채운다.
      const seen = new Map<string, number>();
      for (const [field, value] of values) {
        const n = seen.get(field) ?? 0;
        seen.set(field, n + 1);
        const target = now.filter((f) => f.name === field)[n];
        if (target && (isBox(target) ? String(target.checked) : target.value) !== value) { write(target, value); changed = true; }
      }
    }
    // 이 자리는 화면을 다시 보여줄 때도 지나므로, 채웠다는 사실은 따로 기억한다.
    if (changed) filled.current = true;
    const timer = setTimeout(() => setRestored(filled.current));
    const keep = () => store.set(key.current, JSON.stringify(read(form)));
    form.addEventListener('input', keep);
    form.addEventListener('change', keep);
    return () => { clearTimeout(timer); form.removeEventListener('input', keep); form.removeEventListener('change', keep); };
  }, [ref, name]);

  return {
    restored,
    /** 보내는 순간 지운다. 오류로 돌아오면 다시 남긴다. */
    onSend: () => { sent.current = true; filled.current = false; store.drop(key.current); setRestored(false); },
    onFail: () => { sent.current = false; if (ref.current) store.set(key.current, JSON.stringify(read(ref.current))); },
    discard: () => { store.drop(key.current); window.location.reload(); },
  };
}
