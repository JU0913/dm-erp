'use client';

import { useState } from 'react';
import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { countedIn, defaultMinutes, HANDOUT, hours, isTarget, METHODS, type Course, type Person, type Session } from '@/lib/training';
import { saveSession } from '../actions';

const label = 'block space-y-1.5 text-sm font-medium';
const required = <span className="text-red-700"> (필수)</span>;
const span = (from: string, to: string) => {
  const minutes = (Date.parse(`2000-01-01T${to}Z`) - Date.parse(`2000-01-01T${from}Z`)) / 60_000;
  return minutes > 0 ? minutes : 0;
};
const working = (p: Person, day: string) => !p.left_on || !day || p.left_on >= day;

export function SessionForm({ courses, people, today, session, courseId }: { courses: Course[]; people: Person[]; today: string; session?: Session; courseId?: string }) {
  const [course, setCourse] = useState(() => courses.find((c) => c.id === (session?.course_id ?? courseId)) ?? courses[0]);
  const [heldOn, setHeldOn] = useState(session?.held_on ?? today);
  const [method, setMethod] = useState<string>(session?.method ?? METHODS[0]);
  const [start, setStart] = useState(session?.starts_at?.slice(0, 5) ?? '');
  const [end, setEnd] = useState(session?.ends_at?.slice(0, 5) ?? '');
  const [minutes, setMinutes] = useState(session?.minutes ? String(session.minutes) : '');
  /** 손으로 바꾼 것만 담는다. 나머지는 교육과 날짜에 맞춰 다시 계산한다. */
  const [picked, setPicked] = useState<Record<string, boolean>>(() => (session ? Object.fromEntries(people.map((p) => [p.id, session.attendees.some((a) => a.id === p.id)])) : {}));
  const [times, setTimes] = useState<Record<string, string>>(() => Object.fromEntries((session?.attendees ?? []).map((a) => [a.id, String(a.minutes)])));

  const handout = method === HANDOUT;
  // 채용 시 교육과 필요할 때 하는 교육은 해당하는 사람만 고르게 비워 둔다.
  const auto = (p: Person) => !['hire', 'event'].includes(course.cycle) && isTarget(course, p) && p.hired_on <= heldOn;
  const listed = people.filter((p) => working(p, heldOn) || picked[p.id]);
  const main = listed.filter((p) => isTarget(course, p) || session?.attendees.some((a) => a.id === p.id));
  const others = listed.filter((p) => !main.includes(p));
  const isOn = (p: Person) => picked[p.id] ?? auto(p);
  const timeOf = (p: Person) => times[p.id] ?? String(defaultMinutes(course, p, Number(minutes) || 0) || '');
  const chosen = listed.filter(isOn);
  const setTime = (from: string, to: string) => { setStart(from); setEnd(to); if (from && to) setMinutes(String(span(from, to) || '')); };

  const row = (p: Person) => (
    <li key={p.id} className="flex items-center justify-between gap-3 py-1.5">
      <label className="flex min-h-11 flex-1 items-center gap-3">
        <input type="checkbox" checked={isOn(p)} onChange={(e) => setPicked((s) => ({ ...s, [p.id]: e.target.checked }))} className="size-5 accent-orange-600" />
        <span>{p.name} <span className="text-stone-500">{p.position}</span></span>
      </label>
      {!handout && isOn(p) && (
        <span className="flex items-center gap-1.5 text-sm">
          <input inputMode="numeric" aria-label={`${p.name} 받은 시간(분)`} value={timeOf(p)} onChange={(e) => setTimes((s) => ({ ...s, [p.id]: e.target.value.replace(/\D/g, '') }))} className={`${input} !w-20 text-right`} />분
        </span>
      )}
    </li>
  );

  return (
    <SaveForm action={saveSession} submitLabel="저장" sticky>
      {session && <input type="hidden" name="id" value={session.id} />}
      <input type="hidden" name="attendees" value={JSON.stringify(chosen.map((p) => ({ id: p.id, minutes: handout ? 0 : Number(timeOf(p)) })))} />
      <label className={label}><span>교육{required}</span>
        <select name="course_id" value={course.id} onChange={(e) => setCourse(courses.find((c) => c.id === e.target.value)!)} className={input}>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <p className="text-sm text-stone-600">{course.guide}</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={label}><span>교육한 날{required}</span><input name="held_on" type="date" required value={heldOn} onChange={(e) => setHeldOn(e.target.value)} className={input} /></label>
        <label className={label}><span>진행 상태</span>
          <select key={String(heldOn > today)} name="status" defaultValue={heldOn > today ? 'planned' : session?.status === 'planned' && heldOn === session.held_on ? 'planned' : 'done'} className={input}>
            <option value="planned">예정 (이수로 세지 않음)</option><option value="done">실시함</option>
          </select>
        </label>
      </div>
      {heldOn && <p className="text-sm text-stone-600">이 교육은 <strong>{countedIn(course, heldOn)}</strong> 이수로 셉니다.</p>}
      <label className={label}><span>교육 방법</span>
        <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} className={input}>
          {METHODS.map((m) => <option key={m} disabled={m === HANDOUT && !course.allow_handout}>{m}</option>)}
        </select>
      </label>
      {!handout && (
        <div className="space-y-1.5">
          <div className="grid grid-cols-2 gap-3">
            <label className={label}><span>시작</span><input name="starts_at" type="time" value={start} onChange={(e) => setTime(e.target.value, end)} className={input} /></label>
            <label className={label}><span>끝</span><input name="ends_at" type="time" value={end} onChange={(e) => setTime(start, e.target.value)} className={input} /></label>
            <label className={`${label} col-span-2`}><span>시간(분)</span><input name="minutes" inputMode="numeric" value={minutes} onChange={(e) => setMinutes(e.target.value.replace(/\D/g, ''))} className={input} /></label>
          </div>
          <p className="text-sm text-stone-500">점심이나 쉬는 시간이 끼었으면 시간(분)에서 빼세요. 여러 날에 했다면 날짜마다 따로 기록하세요.</p>
        </div>
      )}
      <fieldset className="rounded-xl border border-stone-200 px-4 py-3">
        <legend className="px-1 text-sm font-medium">{handout ? '자료 받은 사람' : '참석한 사람'} {chosen.length}명</legend>
        <div className="flex gap-4 text-sm font-medium text-orange-700">
          <button type="button" className="min-h-11" onClick={() => setPicked((s) => ({ ...s, ...Object.fromEntries(main.map((p) => [p.id, true])) }))}>대상 모두 고르기</button>
          <button type="button" className="min-h-11" onClick={() => setPicked(Object.fromEntries(people.map((p) => [p.id, false])))}>모두 빼기</button>
        </div>
        {course.monthly && !handout && <p className="text-sm text-stone-500">현장직은 {hours(course.field_minutes / 6)}, 사무직은 {hours(course.office_minutes / 6)}으로 미리 채웁니다. 다르면 고치세요.</p>}
        <ul className="divide-y divide-stone-100">{main.map(row)}</ul>
        {main.length === 0 && <p className="py-2 text-sm text-stone-500">대상으로 정한 직원이 없습니다. 아래에서 고르거나 교육 대상·기준에서 정해 주세요.</p>}
        {others.length > 0 && (
          <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2.5 text-stone-700">다른 직원 {others.length}명 보기</summary><ul className="divide-y divide-stone-100">{others.map(row)}</ul></details>
        )}
      </fieldset>
      <label className={label}><span>장소</span><input name="place" maxLength={100} defaultValue={session?.place} className={input} /></label>
      <label className={label}><span>강사(성명·직위)</span><input name="instructor" maxLength={100} defaultValue={session?.instructor} placeholder="외부 교육이면 기관 이름" className={input} /></label>
      <label className={label}><span>교육 내용</span><textarea name="content" rows={4} maxLength={2000} defaultValue={session?.content} placeholder="예: 리프트 안전 점검, 보호구 착용" className={`${input} py-2.5`} /></label>
      <label className={label}><span>사용 자료</span><input name="materials" maxLength={500} defaultValue={session?.materials} className={input} /></label>
      <label className={label}><span>메모</span><textarea name="note" rows={2} maxLength={500} defaultValue={session?.note} placeholder="예: 수료증 보관 위치, 빠진 사람의 이유" className={`${input} py-2.5`} /></label>
    </SaveForm>
  );
}
