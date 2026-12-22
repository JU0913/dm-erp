'use client';

import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { A4Preview } from '@/components/a4-preview';
import { EmployeePicker } from '@/components/employee-picker';
import { SaveForm } from '@/components/ui/save-form';
import { card, input as inputClass, secondaryButton } from '@/components/ui/styles';
import type { Sources } from '@/lib/documents';
import { buildPage } from '@/lib/doc-engine/page';
import { findMissing, renderBody } from '@/lib/doc-engine/render';
import type { DocField, DocInput, RowValue, TemplateVersion } from '@/lib/doc-engine/types';
import { pickEffective } from '@/lib/effective';
import type { EmployeeOption } from '@/lib/employees';
import { saveDraft } from './actions';

type Value = string | number | null;

function Field({ field, value, onChange, prefix = '' }: { field: DocField; value: Value; onChange: (v: string) => void; prefix?: string }) {
  const props = {
    value: value ?? '', maxLength: field.max, placeholder: field.hint, 'aria-label': prefix ? `${prefix} ${field.label}` : undefined,
    onChange: (e: { target: { value: string } }) => onChange(e.target.value),
  };
  return (
    <label className="block space-y-1.5 text-sm font-medium">
      <span>{field.label}{field.required && <span className="text-red-700"> (필수)</span>}</span>
      {field.type === 'textarea'
        ? <textarea {...props} rows={field.key === 'body' ? 10 : 4} className={`${inputClass} py-2.5`} />
        : <input {...props} type={field.type === 'date' ? 'date' : 'text'} inputMode={field.type === 'number' ? 'numeric' : undefined} className={inputClass} />}
    </label>
  );
}

const OPEN_ROWS = 3; // 이보다 많으면 접어서 보여준다.

/** 접었다 펴는 한 줄. 접혀 있어도 이름과 내용을 알아볼 수 있게 요약을 보여준다. */
function RowCard({ index, label, values, startOpen, onRemove, children }: { index: number; label: string; values: Value[]; startOpen: boolean; onRemove: () => void; children: ReactNode }) {
  const [open, setOpen] = useState(startOpen);
  const [first, ...rest] = values.filter((v) => v !== null && v !== '');
  return (
    <div className="relative rounded-xl border border-stone-200">
      <details open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
        <summary className="flex min-h-12 cursor-pointer list-none items-center gap-2 py-2 pl-3 pr-14 text-sm [&::-webkit-details-marker]:hidden">
          <ChevronDown aria-hidden className={`size-4 shrink-0 text-stone-500 ${open ? '' : '-rotate-90'}`} />
          <span className="shrink-0 font-medium">{index + 1}번{first !== undefined && ` ${first}`}</span>
          {!open && <span className="truncate text-stone-500">{rest.join(' · ')}</span>}
        </summary>
        <div className="space-y-3 px-3 pb-3">{children}</div>
      </details>
      <button type="button" aria-label={`${label} ${index + 1}번 빼기`} onClick={onRemove} className="absolute right-1 top-1 grid size-10 place-items-center rounded-xl text-stone-500 hover:bg-stone-100">
        <Trash2 aria-hidden className="size-4" />
      </button>
    </div>
  );
}

export function DocumentEditor({ documentId, templateKey, version, sources, logos, employees, initial, revisionOf, sourceKey }: {
  documentId?: string; sourceKey?: string; templateKey: string; version: TemplateVersion; sources: Sources; logos: Record<string, string>; employees: EmployeeOption[];
  initial: { issued_on: string; site_id: string; input: DocInput }; revisionOf?: string;
}) {
  const [issuedOn, setIssuedOn] = useState(initial.issued_on);
  const [siteId, setSiteId] = useState(initial.site_id);
  const [input, setInput] = useState<DocInput>(initial.input);
  const [tab, setTab] = useState<'write' | 'preview'>('write');
  const set = (key: string, value: Value | RowValue[]) => setInput((s) => ({ ...s, [key]: value }));

  const initialRows = (key: string) => (Array.isArray(initial.input[key]) ? initial.input[key].length : 0);

  const company = pickEffective(sources.companies, issuedOn);
  const draft = useDeferredValue(input);
  const html = useMemo(() => {
    const brand = pickEffective(sources.brands, issuedOn);
    return buildPage('미리보기', renderBody(version.body_html, version.fields_schema, version.required_company, {
      company: { ...company }, site: { ...sources.sites.find((s) => s.id === siteId) }, input: draft, issued_on: issuedOn, doc_no: null,
      logoUrl: logos[brand?.logo_file_id ?? ''],
    }), { color: brand?.primary_color });
  }, [company, draft, issuedOn, logos, siteId, sources, version]);
  const missingCompany = findMissing([], version.required_company, { company: { ...company }, input: {} });

  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
      <div className="flex gap-2 lg:hidden">
        {(['write', 'preview'] as const).map((t) => (
          <button key={t} type="button" aria-pressed={tab === t} onClick={() => setTab(t)}
            className={`min-h-11 flex-1 rounded-xl text-sm font-medium ${tab === t ? 'bg-stone-800 text-white' : 'border border-stone-300 bg-white'}`}>
            {t === 'write' ? '작성' : '미리보기'}
          </button>
        ))}
      </div>

      <section className={`${card} ${tab === 'write' ? '' : 'hidden'} lg:block`}>
        <SaveForm action={saveDraft} submitLabel="저장" sticky>
          <input type="hidden" name="id" value={documentId ?? ''} />
          <input type="hidden" name="template" value={templateKey} />
          <input type="hidden" name="source_key" value={sourceKey ?? ''} />
          <input type="hidden" name="input" value={JSON.stringify(input)} />
          {revisionOf && <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">{revisionOf}의 개정본입니다. 발행하면 원본은 &lsquo;개정됨&rsquo;이 됩니다.</p>}
          {missingCompany.length > 0 && (
            <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">이 발행일에 유효한 법인정보에 {missingCompany.map((m) => m.label).join(', ')}이(가) 비어 있어 발행할 수 없습니다. 저장은 됩니다.</p>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1.5 text-sm font-medium"><span>발행일<span className="text-red-700"> (필수)</span></span>
              <input name="issued_on" type="date" required value={issuedOn} onChange={(e) => setIssuedOn(e.target.value)} className={inputClass} />
            </label>
            <label className="block space-y-1.5 text-sm font-medium"><span>사업장</span>
              <select name="site_id" value={siteId} onChange={(e) => setSiteId(e.target.value)} className={inputClass}>
                {sources.sites.map((s) => <option key={s.id} value={s.id}>{s.name} ({s.status})</option>)}
              </select>
            </label>
          </div>
          {version.fields_schema.map((field) => {
            if (field.type === 'employee') {
              return (
                <EmployeePicker key={field.key} label={field.label} required={field.required} max={field.max} value={String(input[field.key] ?? '')}
                  pool={field.pool ?? 'active'} on={issuedOn} employees={employees} onChange={(v) => set(field.key, v)}
                  onPick={(e) => setInput((s) => ({
                    ...s, [field.key]: e.name,
                    ...Object.fromEntries(Object.entries(field.fill ?? {}).map(([to, from]) => [to, e[from as keyof EmployeeOption] || null])),
                  }))} />
              );
            }
            if (field.type !== 'rows') return <Field key={field.key} field={field} value={(input[field.key] ?? null) as Value} onChange={(v) => set(field.key, v)} />;
            const rows = (Array.isArray(input[field.key]) ? input[field.key] : []) as RowValue[];
            const blank = Object.fromEntries((field.columns ?? []).map((c) => [c.key, c.default ?? null]));
            return (
              <fieldset key={field.key} className="space-y-3">
                <legend className="text-sm font-medium">{field.label}{rows.length > OPEN_ROWS && ` ${rows.length}건`}<span className="text-red-700"> (필수)</span></legend>
                {rows.map((row, i) => (
                  <RowCard key={i} index={i} label={field.label} values={(field.columns ?? []).map((c) => row[c.key])}
                    startOpen={initialRows(field.key) <= OPEN_ROWS || i >= initialRows(field.key)} onRemove={() => set(field.key, rows.filter((_, j) => j !== i))}>
                    {field.columns?.map((column) => (
                      <Field key={column.key} field={column} prefix={`${i + 1}번`} value={row[column.key]} onChange={(v) => set(field.key, rows.map((r, j) => (j === i ? { ...r, [column.key]: v } : r)))} />
                    ))}
                  </RowCard>
                ))}
                <button type="button" onClick={() => set(field.key, [...rows, blank])} className={secondaryButton}><Plus aria-hidden className="mr-1 size-4" />{field.label} 추가</button>
              </fieldset>
            );
          })}
        </SaveForm>
      </section>

      <section aria-label="미리보기" className={`${tab === 'preview' ? '' : 'hidden'} lg:sticky lg:top-20 lg:block lg:max-h-[calc(100dvh-6rem)] lg:overflow-y-auto`}>
        <A4Preview html={html} title="문서 미리보기" />
      </section>
    </div>
  );
}
