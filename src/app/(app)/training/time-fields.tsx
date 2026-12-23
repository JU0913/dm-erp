'use client';

import { input } from '@/components/ui/styles';
import { hasOfficeTime, hours, officeMinutes, spanMinutes, type Course } from '@/lib/training';

const label = 'block space-y-1.5 text-sm font-medium';
const digits = (value: string) => value.replace(/\D/g, '');

export type Times = { start: string; end: string; /** 현장직을 포함한 전체 시간(분) */ minutes: string; office: string };

/** 시작·끝과 교육 시간. 시각을 넣으면 시간이 채워지고, 시간은 손으로 고칠 수 있다. */
export function TimeFields({ course, value, onChange, names }: {
  course: Course; value: Times; onChange: (value: Times) => void; names: { minutes: string; office: string };
}) {
  const split = hasOfficeTime(course);
  const withMinutes = (next: Times, minutes: string): Times => ({ ...next, minutes, office: split && minutes ? String(officeMinutes(course, Number(minutes))) : '' });
  const setTime = (next: Times) => onChange(next.start && next.end ? withMinutes(next, String(spanMinutes(next.start, next.end) || '')) : next);
  const hint = (minutes: string) => (Number(minutes) ? ` · ${hours(Number(minutes))}` : '');
  return (
    <div className="space-y-1.5">
      <div className="grid grid-cols-2 gap-3">
        <label className={label}><span>시작</span><input name="starts_at" type="time" value={value.start} onChange={(e) => setTime({ ...value, start: e.target.value })} className={input} /></label>
        <label className={label}><span>끝</span><input name="ends_at" type="time" value={value.end} onChange={(e) => setTime({ ...value, end: e.target.value })} className={input} /></label>
        <label className={`${label} ${split ? '' : 'col-span-2'}`}><span>{split ? '현장직 시간(분)' : '시간(분)'}{hint(value.minutes)}</span>
          <input name={names.minutes} inputMode="numeric" value={value.minutes} onChange={(e) => onChange(withMinutes(value, digits(e.target.value)))} className={input} />
        </label>
        {split && (
          <label className={label}><span>사무직 시간(분){hint(value.office)}</span>
            <input name={names.office} inputMode="numeric" value={value.office} onChange={(e) => onChange({ ...value, office: digits(e.target.value) })} className={input} />
          </label>
        )}
      </div>
      <p className="text-sm text-stone-500">시작과 끝을 넣으면 시간이 자동으로 채워지고, 직접 고칠 수도 있습니다. 점심이나 쉬는 시간은 빼세요.</p>
    </div>
  );
}
