'use client';

import { startTransition, useOptimistic, useState } from 'react';
import { CODE_LABEL, CODES, type Code } from '@/lib/leave';
import { setEntry } from './actions';

export type GridDay = { day: string; date: number; weekday: string; week: number; holiday?: string; isToday: boolean };
export type GridRow = { id: string; name: string; codes: Record<string, Code>; off: string[]; early: number; leave: number };

const TONE: Record<Code, string> = {
  조: 'bg-amber-100 text-amber-900', 연: 'bg-orange-600 text-white', 반: 'bg-orange-200 text-orange-900', 공: 'bg-sky-100 text-sky-900', 결: 'bg-red-600 text-white',
};

export function MonthGrid({ days, rows, editable }: { days: GridDay[]; rows: GridRow[]; editable: boolean }) {
  const [changes, change] = useOptimistic<Record<string, Code | null>, [string, Code | null]>({}, (now, [key, code]) => ({ ...now, [key]: code }));
  const [error, setError] = useState('');
  const weeks = days.reduce<{ week: number; span: number }[]>((list, d) => {
    if (list.at(-1)?.week === d.week) list.at(-1)!.span += 1;
    else list.push({ week: d.week, span: 1 });
    return list;
  }, []);
  const edge = (d: GridDay) => (d.weekday === '월' ? 'border-l border-l-stone-300' : '');

  const save = (id: string, day: string, code: Code | null) => startTransition(async () => {
    change([`${id}|${day}`, code]);
    const result = await setEntry(id, day, code);
    setError(result?.ok ? '' : result?.message ?? '');
  });

  return (
    <>
      {error && <p role="alert" className="mb-3 text-sm text-red-700">{error}</p>}
      <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
        <table className="w-full border-collapse text-center text-sm">
          <thead className="text-xs text-stone-600">
            <tr>
              <th scope="col" rowSpan={2} className="sticky left-0 z-10 min-w-20 border-b border-r border-stone-200 bg-white px-3 text-left font-medium">이름</th>
              {weeks.map((w) => <th key={w.week} colSpan={w.span} className="border-l border-stone-300 py-1.5 font-medium">{w.week}주차</th>)}
              <th scope="col" rowSpan={2} className="min-w-12 border-b border-l border-stone-300 px-1 font-medium">조퇴<br />횟수</th>
              <th scope="col" rowSpan={2} className="min-w-12 border-b border-stone-200 px-1 font-medium">연차<br />차감</th>
            </tr>
            <tr>
              {days.map((d) => (
                <th key={d.day} scope="col" title={d.holiday} className={`min-w-9 border-b border-stone-200 py-1 font-medium ${edge(d)} ${d.holiday ? 'bg-red-50 text-red-700' : d.isToday ? 'bg-orange-50 text-orange-700' : ''}`}>
                  {d.date}<br />{d.weekday}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id} className="border-b border-stone-100 last:border-0">
                <th scope="row" className="sticky left-0 z-10 whitespace-nowrap border-r border-stone-200 bg-white px-3 text-left font-medium">{row.name}</th>
                {days.map((d) => {
                  const key = `${row.id}|${d.day}`;
                  const code = key in changes ? changes[key] : row.codes[d.day] ?? null;
                  const off = row.off.includes(d.day);
                  const look = `h-9 w-full ${code ? `font-semibold ${TONE[code]}` : 'text-stone-300'}`;
                  return (
                    <td key={d.day} className={`p-0 ${edge(d)} ${d.holiday || off ? 'bg-stone-100' : ''}`}>
                      {editable && !off && (!d.holiday || code) ? (
                        <select value={code ?? ''} aria-label={`${row.name} ${d.day}`} onChange={(e) => save(row.id, d.day, (e.target.value || null) as Code | null)}
                          className={`${look} cursor-pointer appearance-none text-center [text-align-last:center] focus-visible:outline-2 focus-visible:outline-orange-600`}>
                          <option value="" className="bg-white text-stone-900">·</option>
                          {CODES.map((c) => <option key={c} value={c} label={c} className="bg-white text-stone-900">{c}</option>)}
                        </select>
                      ) : code && <span title={CODE_LABEL[code]} className={`flex items-center justify-center ${look}`}>{code}</span>}
                    </td>
                  );
                })}
                <td className="border-l border-stone-300">{row.early}</td>
                <td>{row.leave}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
