'use client';

import { useId, useState } from 'react';
import { filterEmployees, type EmployeeOption } from '@/lib/employees';
import { input as inputClass } from './ui/styles';

/** 이름 입력칸. 직원을 고르면 onPick으로 알려주고, 명단에 없는 이름도 직접 쓸 수 있다. */
export function EmployeePicker({ label, required, max, value, pool, on, employees, onChange, onPick }: {
  label: string; required?: boolean; max?: number; value: string; pool: 'active' | 'all'; on: string;
  employees: EmployeeOption[]; onChange: (value: string) => void; onPick: (employee: EmployeeOption) => void;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(0);
  const options = open ? filterEmployees(employees, pool, on, value) : [];
  const pick = (employee: EmployeeOption) => { onPick(employee); setOpen(false); };

  return (
    <div className="relative space-y-1.5 text-sm" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <label htmlFor={id} className="block font-medium">{label}{required && <span className="text-red-700"> (필수)</span>}</label>
      <input
        id={id} value={value} maxLength={max} autoComplete="off" className={inputClass}
        placeholder={employees.length ? '이름을 치거나 눌러서 고르세요' : undefined}
        role="combobox" aria-expanded={options.length > 0} aria-controls={`${id}-list`} aria-activedescendant={options.length ? `${id}-${cursor}` : undefined}
        onFocus={() => setOpen(true)} onClick={() => setOpen(true)}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setCursor(0); }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing || options.length === 0) return; // 한글 조합 중인 Enter는 무시한다.
          if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setCursor((c) => (c + (e.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length); }
          else if (e.key === 'Enter') { e.preventDefault(); pick(options[Math.min(cursor, options.length - 1)]); }
          else if (e.key === 'Escape') setOpen(false);
        }}
      />
      {options.length > 0 && (
        <ul id={`${id}-list`} role="listbox" aria-label="직원" className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-xl border border-stone-200 bg-white py-1 shadow-lg">
          {options.map((e, i) => (
            <li key={e.id} id={`${id}-${i}`} role="option" aria-selected={i === cursor} onPointerDown={(ev) => ev.preventDefault()} onClick={() => pick(e)} onPointerMove={() => setCursor(i)}
              className={`cursor-pointer px-3 py-2.5 ${i === cursor ? 'bg-orange-50' : ''}`}>
              <span className="font-medium">{e.name}</span>
              <span className="ml-2 text-stone-500">{[e.department, `${e.hired_on} 입사`, e.left_on && `${e.left_on} 퇴직`].filter(Boolean).join(' · ')}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
