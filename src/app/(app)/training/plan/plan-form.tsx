'use client';

import { useState } from 'react';
import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { HANDOUT, METHOD_LABEL, METHODS, sessionMinutes, type Course, type Plan } from '@/lib/training';
import { savePlan } from '../actions';
import { TimeFields, type Times } from '../time-fields';

const label = 'block space-y-1.5 text-sm font-medium';

export function PlanForm({ course, slot, plan }: { course: Course; slot: string; plan?: Plan }) {
  const [method, setMethod] = useState<string>(plan?.method ?? METHODS[0]);
  const [skipped, setSkipped] = useState(plan?.skipped ?? false);
  const [times, setTimes] = useState<Times>(() => {
    const { field, office } = sessionMinutes(course, plan);
    return { start: plan?.starts_at?.slice(0, 5) ?? '', end: plan?.ends_at?.slice(0, 5) ?? '', minutes: field ? String(field) : '', office: office ? String(office) : '' };
  });
  const [min, max] = slot.includes(':') ? [undefined, slot.slice(0, 10)] : slot.length === 7 ? [`${slot}-01`, `${slot}-31`] : [`${slot}-01-01`, `${slot}-12-31`];
  // 2월 31일처럼 없는 날은 max로 쓸 수 없어 그 달의 마지막 날로 바꾼다.
  const last = max && slot.length === 7 ? `${slot}-${new Date(Date.UTC(Number(slot.slice(0, 4)), Number(slot.slice(5)), 0)).getUTCDate()}` : max;
  return (
    <SaveForm action={savePlan} submitLabel="일정 저장" sticky>
      <input type="hidden" name="course_id" value={course.id} />
      <input type="hidden" name="slot" value={slot} />
      {course.monthly && (
        <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="skipped" checked={skipped} onChange={(e) => setSkipped(e.target.checked)} className="size-5 accent-orange-600" />이 달은 교육하지 않음 (할 일에서도 빠짐)</label>
      )}
      <div className={skipped ? 'hidden' : 'space-y-4'}>
        <label className={label}><span>교육할 날</span><input name="held_on" type="date" min={min} max={last} defaultValue={plan?.held_on ?? ''} className={input} /></label>
        <label className={label}><span>교육 방법</span>
          <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} className={input}>
            {METHODS.map((m) => <option key={m} value={m} disabled={m === HANDOUT && !course.allow_handout}>{METHOD_LABEL[m]}</option>)}
          </select>
        </label>
        {method !== HANDOUT && <TimeFields course={course} value={times} onChange={setTimes} names={{ minutes: 'field_minutes', office: 'office_minutes' }} />}
        <label className={label}><span>장소</span><input name="place" maxLength={100} defaultValue={plan?.place} className={input} /></label>
        <label className={label}><span>강사(성명·직위)</span><input name="instructor" maxLength={100} defaultValue={plan?.instructor} placeholder="외부 교육이면 기관 이름" className={input} /></label>
        <label className={label}><span>교육 내용</span><textarea name="content" rows={3} maxLength={2000} defaultValue={plan?.content} placeholder="예: 리프트 안전 점검, 보호구 착용" className={`${input} py-2.5`} /></label>
        <label className={label}><span>사용 자료</span><input name="materials" maxLength={500} defaultValue={plan?.materials} className={input} /></label>
        {course.monthly && !slot.endsWith('-12') && (
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="rest" className="size-5 shrink-0 accent-orange-600" />시간, 방법, 장소, 강사를 12월까지 남은 달에도 똑같이 넣기</label>
        )}
      </div>
    </SaveForm>
  );
}
