import type { FieldDef } from '@/lib/company';
import { input } from './styles';

type Values = Record<string, unknown>;

export function Fields({ fields, values = {} }: { fields: FieldDef[]; values?: Values }) {
  return fields.map(({ key, label, type = 'text', options, required, max, hint }) => {
    const common = { name: key, required, defaultValue: values[key] === null ? '' : String(values[key] ?? ''), className: input };
    return (
      <label key={key} className="block space-y-1.5 text-sm font-medium">
        <span>{label}{required && <span className="text-red-700"> (필수)</span>}</span>
        {type === 'textarea' ? <textarea {...common} maxLength={max} rows={3} className={`${input} py-2.5`} />
          : type === 'select' ? (
            <select {...common}>
              {!required && <option value="">정하지 않음</option>}
              {options?.map((o) => <option key={o}>{o}</option>)}
            </select>
          ) : <input {...common} type={type === 'number' ? 'text' : type} inputMode={type === 'number' ? 'numeric' : undefined} maxLength={max} placeholder={hint} />}
      </label>
    );
  });
}

export function EffectiveDateField({ hint, label = '시행일' }: { hint: string; label?: string }) {
  return (
    <div className="space-y-1.5 text-sm">
      <label className="block space-y-1.5 font-medium">
        <span>{label}<span className="text-red-700"> (필수)</span></span>
        <input name="effective_from" type="date" required aria-describedby="effective-hint" className={input} />
      </label>
      <p id="effective-hint" className="text-stone-500">{hint}</p>
    </div>
  );
}

export function Details({ fields, values }: { fields: FieldDef[]; values: Values }) {
  return (
    <dl className="divide-y divide-stone-100 text-sm">
      {fields.map(({ key, label, type, essential }) => {
        const value = values[key];
        const empty = value === null || value === undefined || value === '';
        const text = key === 'capital' && !empty ? Number(value).toLocaleString('ko-KR') : String(value ?? '');
        return (
          <div key={key} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5">
            <dt className="text-stone-500">{label}</dt>
            <dd className={type === 'textarea' ? 'whitespace-pre-wrap' : undefined}>
              {!empty ? text : essential ? <span className="font-medium text-red-700">입력 필요</span> : <span className="text-stone-400">없음</span>}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}
