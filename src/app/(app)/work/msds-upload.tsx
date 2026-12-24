'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { matchProduct } from '@/lib/msds';
import { addMsds } from './msds-actions';

type Product = { id: string; title: string; has: boolean };
type Row = { file: File; target: string; state: '' | '올림' | string };
const NEW = 'new';

/** MSDS 파일 여러 개를 고르면 파일 이름으로 제품을 찾아 짝을 지어 준다. 맞는지 보고 한꺼번에 올린다. */
export function MsdsUpload({ products }: { products: Product[] }) {
  const router = useRouter();
  const [rows, setRows] = useState<Row[]>([]);
  const [busy, setBusy] = useState(false);
  const without = products.filter((p) => !p.has).length;
  const left = rows.filter((r) => r.state !== '올림');
  const set = (i: number, value: Partial<Row>) => setRows((list) => list.map((r, n) => (n === i ? { ...r, ...value } : r)));
  const upload = async () => {
    setBusy(true);
    for (const [i, row] of rows.entries()) {
      if (row.state === '올림') continue;
      const form = new FormData();
      form.set('file', row.file);
      form.set('target', row.target);
      try {
        const result = await addMsds(form);
        set(i, { state: result?.ok ? '올림' : result?.message ?? '올리지 못했습니다.' });
      } catch { set(i, { state: '올리지 못했습니다. 다시 시도해 주세요.' }); }
    }
    setBusy(false);
    router.refresh();
  };
  return (
    <section aria-label="MSDS 파일 올리기" className="space-y-3 rounded-2xl border border-stone-200 bg-white p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p><strong>제품 {products.length}종</strong> 중 MSDS 파일이 없는 것 <strong className={without ? 'text-orange-700' : 'text-green-700'}>{without}종</strong></p>
        <label className={`${secondaryButton} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange-700`}>MSDS 파일 여러 개 올리기
          <input type="file" multiple accept=".pdf" className="sr-only" disabled={busy} onChange={(e) => { setRows([...(e.target.files ?? [])].map((file) => ({ file, target: matchProduct(file.name, products) ?? NEW, state: '' }))); e.target.value = ''; }} />
        </label>
      </div>
      {rows.length > 0 && (
        <>
          <p className="text-stone-600">파일 이름으로 제품을 찾았습니다. 맞는지 확인하고 올리세요.</p>
          <ul className="max-h-72 divide-y divide-stone-100 overflow-y-auto">
            {rows.map((r, i) => (
              <li key={`${r.file.name}-${i}`} className="grid items-center gap-2 py-2 sm:grid-cols-2">
                <span className="truncate" title={r.file.name}>{r.file.name}</span>
                {r.state === '올림' ? <span className="text-green-700">올렸습니다</span> : (
                  <span className="space-y-1"><select aria-label={`${r.file.name}의 제품`} value={r.target} disabled={busy} onChange={(e) => set(i, { target: e.target.value })} className={input}>
                    <option value={NEW}>새 제품으로 등록</option>{products.map((p) => <option key={p.id} value={p.id}>{p.title}</option>)}
                  </select>{r.state && <span role="alert" className="block text-red-700">{r.state}</span>}</span>
                )}
              </li>
            ))}
          </ul>
          {left.length > 0 ? <button type="button" disabled={busy} onClick={() => void upload()} className={primaryButton}>{busy ? '올리는 중…' : `${left.length}개 올리기`}</button>
            : <p role="status" className="text-green-700">{rows.length}개를 모두 올렸습니다.</p>}
        </>
      )}
    </section>
  );
}
