'use client';

import { useState } from 'react';
import { Rules } from '@/components/ui/rules';
import { SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { TRAINING_RULES } from '@/config/rules';
import { docsOf } from '@/config/training-docs';
import { countedIn, forYear, HANDOUT, hasOfficeTime, isTarget, METHOD_LABEL, METHODS, officeMinutes, ONLINE, sessionMinutes, targetOf, type Course, type Person, type Plan, type Session } from '@/lib/training';
import { saveSession } from '../actions';
import { TimeFields, type Times } from '../time-fields';

const label = 'block space-y-1.5 text-sm font-medium';
const required = <span className="text-red-700"> (필수)</span>;
/** 자료 게시·발송으로 정한 교육은 그 방법을 먼저 고른다. */
const usualMethod = (c: Course) => (docsOf(c.code).handout && c.allow_handout ? HANDOUT : METHODS[0]);
const working = (p: Person, day: string) => !p.left_on || !day || p.left_on >= day;

/** 저장된 기록에서 전체 시간과 사무직 시간을 되찾는다. */
function savedTimes(session: Session, course: Course, people: Person[]): Times {
  const office = session.attendees.find((a) => people.some((p) => p.id === a.id && targetOf(p).work_kind === '사무직'))?.minutes;
  return { start: session.starts_at?.slice(0, 5) ?? '', end: session.ends_at?.slice(0, 5) ?? '', minutes: session.minutes ? String(session.minutes) : '', office: String(office || officeMinutes(course, session.minutes) || '') };
}
function plannedTimes(course: Course, plan: Plan | undefined, year: number): Times {
  const { field, office } = sessionMinutes(forYear(course, year), plan);
  return { start: plan?.starts_at?.slice(0, 5) ?? '', end: plan?.ends_at?.slice(0, 5) ?? '', minutes: field ? String(field) : '', office: office ? String(office) : '' };
}

export function SessionForm({ courses, people, today, session, courseId, slot, plan }: {
  courses: Course[]; people: Person[]; today: string; session?: Session; courseId?: string; /** 연간 일정에서 왔을 때의 자리와 정해 둔 내용. */ slot?: string; plan?: Plan;
}) {
  const [course, setCourse] = useState(() => courses.find((c) => c.id === (session?.course_id ?? courseId)) ?? courses[0]);
  // 다른 달의 일정인데 오늘 날짜를 넣으면 엉뚱한 기간의 이수가 되므로 비워 둔다.
  const [heldOn, setHeldOn] = useState(session?.held_on ?? plan?.held_on ?? (!slot || slot.includes(':') || today.startsWith(slot) ? today : ''));
  const [method, setMethod] = useState<string>(session?.method ?? plan?.method ?? usualMethod(course));
  const [times, setTimes] = useState<Times>(() => (session ? savedTimes(session, course, people) : plannedTimes(course, plan, Number((slot ?? today).slice(0, 4)))));
  /** 손으로 바꾼 것만 담는다. 나머지는 교육과 날짜에 맞춰 다시 계산한다. */
  const [picked, setPicked] = useState<Record<string, boolean>>(() => (session ? Object.fromEntries(people.map((p) => [p.id, session.attendees.some((a) => a.id === p.id)])) : {}));
  const usual = (p: Person, t: Times) => (hasOfficeTime(course) && targetOf(p).work_kind === '사무직' ? t.office : t.minutes);
  const [own, setOwn] = useState<Record<string, string>>(() => Object.fromEntries((session?.attendees ?? []).flatMap((a) => {
    const p = people.find((x) => x.id === a.id);
    return p && usual(p, times) !== String(a.minutes) ? [[a.id, String(a.minutes)]] : [];
  })));

  const handout = method === HANDOUT;
  const names = handout ? docsOf(course.code).handout ?? { day: '교육한 날', place: '장소', people: '자료 받은 사람' } : { day: '교육한 날', place: '장소', people: '참석한 사람' };
  // 채용 시 교육과 필요할 때 하는 교육은 해당하는 사람만 고르게 비워 둔다.
  const auto = (p: Person) => !['hire', 'event'].includes(course.cycle) && isTarget(course, p) && (!heldOn || p.hired_on <= heldOn)
    && (!slot?.includes(':') || slot.endsWith(p.id));
  const listed = people.filter((p) => working(p, heldOn) || picked[p.id]);
  const main = listed.filter((p) => isTarget(course, p) || session?.attendees.some((a) => a.id === p.id));
  const others = listed.filter((p) => !main.includes(p));
  const isOn = (p: Person) => picked[p.id] ?? auto(p);
  const timeOf = (p: Person) => own[p.id] ?? usual(p, times);
  const chosen = listed.filter(isOn);

  const row = (p: Person) => (
    <li key={p.id} className="flex items-center justify-between gap-2 border-b border-stone-100 py-0.5">
      <label className="flex min-h-11 min-w-0 flex-1 items-center gap-2 text-sm lg:min-h-9">
        <input type="checkbox" checked={isOn(p)} onChange={(e) => setPicked((s) => ({ ...s, [p.id]: e.target.checked }))} className="size-5 shrink-0 accent-orange-600" />
        <span className="truncate">{p.name} <span className="text-xs text-stone-500">{p.position}</span></span>
      </label>
      {!handout && isOn(p) && (
        <span className="flex items-center gap-1.5 text-sm">
          <input inputMode="numeric" aria-label={`${p.name} 받은 시간(분)`} value={timeOf(p)} onChange={(e) => setOwn((s) => ({ ...s, [p.id]: e.target.value.replace(/\D/g, '') }))} className={`${input} !min-h-8 !w-14 !px-2 text-right`} />분
        </span>
      )}
    </li>
  );

  return (
    <SaveForm action={saveSession} submitLabel="저장" sticky>
      {session && <input type="hidden" name="id" value={session.id} />}
      <input type="hidden" name="attendees" value={JSON.stringify(chosen.map((p) => ({ id: p.id, minutes: handout ? 0 : Number(timeOf(p)) })))} />
      {/* 넓은 칸에서는 왼쪽에 내용, 오른쪽에 사람을 나란히 놓는다. */}
      <div className="@container"><div className="grid gap-x-6 gap-y-4 @3xl:grid-cols-2">
      <div className="min-w-0 space-y-4">
      <label className={label}><span>교육{required}</span>
        <select name="course_id" value={course.id} onChange={(e) => {
          const next = courses.find((c) => c.id === e.target.value)!;
          setCourse(next);
          setMethod(usualMethod(next));
          setTimes({ ...plannedTimes(next, undefined, Number((heldOn || today).slice(0, 4))), start: '', end: '' });
          setOwn({});
        }} className={input}>
          {courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
      </label>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className={label}><span>{names.day}{required}</span><input name="held_on" type="date" required value={heldOn} onChange={(e) => setHeldOn(e.target.value)} className={input} /></label>
        <label className={label}><span>진행 상태</span>
          <select key={String(!heldOn || heldOn > today)} name="status" defaultValue={!heldOn || heldOn > today ? 'planned' : session?.status === 'planned' && heldOn === session.held_on ? 'planned' : 'done'} className={input}>
            <option value="planned">예정 (이수로 세지 않음)</option><option value="done">실시함</option>
          </select>
        </label>
      </div>
      {heldOn && <p className="text-sm text-stone-600">이 교육은 <strong>{countedIn(course, heldOn)}</strong> 이수로 셉니다.</p>}
      <label className={label}><span>교육 방법</span>
        <select name="method" value={method} onChange={(e) => setMethod(e.target.value)} className={input}>
          {METHODS.map((m) => <option key={m} value={m} disabled={m === HANDOUT && !course.allow_handout}>{METHOD_LABEL[m]}</option>)}
        </select>
      </label>
      {method === ONLINE && course.online_percent < 100 && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">이 교육은 녹화 강의가 전체 시간의 {course.online_percent}%까지만 인정됩니다. 넘는 시간은 이수로 세지 않습니다.</p>
      )}
      {!handout && (
        <>
          {/* 전체 시간을 바꾸면 사람마다 고친 시간도 새 시간으로 맞춘다. */}
          <TimeFields course={course} value={times} onChange={(next) => { if (next.minutes !== times.minutes || next.office !== times.office) setOwn({}); setTimes(next); }} names={{ minutes: 'minutes', office: 'office_minutes' }} />
          <p className="text-sm text-stone-500">여러 날에 했다면 날짜마다 따로 기록하세요.</p>
        </>
      )}
      <label className={label}><span>{names.place}</span><input name="place" maxLength={100} placeholder={course.code === 'disability' ? '예: 휴게실 게시판' : course.code === 'pension' ? '예: 이메일, 우편' : undefined} defaultValue={session?.place ?? plan?.place} className={input} /></label>
      {!handout && <>
      <label className={label}><span>강사(성명·직위)</span><input name="instructor" maxLength={100} defaultValue={session?.instructor ?? plan?.instructor} placeholder="외부 교육이면 기관 이름" className={input} /></label>
      <label className={label}><span>교육 내용</span><textarea name="content" rows={3} maxLength={2000} defaultValue={session?.content ?? plan?.content} placeholder="예: 리프트 안전 점검, 보호구 착용" className={`${input} py-2.5`} /></label>
      <label className={label}><span>사용 자료</span><input name="materials" maxLength={500} defaultValue={session?.materials ?? plan?.materials} className={input} /></label>
      </>}
      <label className={label}><span>메모</span><textarea name="note" rows={2} maxLength={500} defaultValue={session?.note} placeholder="예: 수료증 보관 위치, 빠진 사람의 이유" className={`${input} py-2.5`} /></label>
      </div>
      <div className="min-w-0 space-y-4">
      <fieldset className="@container min-w-0 rounded-xl border border-stone-200 px-4 py-3">
        <legend className="px-1 text-sm font-medium">{names.people} {chosen.length}명</legend>
        <div className="flex gap-4 text-sm font-medium text-orange-700">
          <button type="button" className="min-h-11" onClick={() => setPicked((s) => ({ ...s, ...Object.fromEntries(main.map((p) => [p.id, true])) }))}>대상 모두 고르기</button>
          <button type="button" className="min-h-11" onClick={() => setPicked(Object.fromEntries(people.map((p) => [p.id, false])))}>모두 빼기</button>
        </div>
        {!handout && <p className="text-sm text-stone-500">위에서 정한 시간이 자동으로 들어갑니다. 늦게 오거나 일찍 간 사람만 고치세요.</p>}
        <ul className="grid gap-x-5 @[21rem]:grid-cols-2">{main.map(row)}</ul>
        {main.length === 0 && <p className="py-2 text-sm text-stone-500">대상으로 정한 직원이 없습니다. 아래에서 고르거나 교육 대상·기준에서 정해 주세요.</p>}
        {others.length > 0 && (
          <details className="text-sm"><summary className="min-h-11 cursor-pointer py-2.5 text-stone-700">다른 직원 {others.length}명 보기</summary><ul className="grid gap-x-5 @[21rem]:grid-cols-2">{others.map(row)}</ul></details>
        )}
      </fieldset>
        <Rules rules={[{ text: course.guide }, ...(TRAINING_RULES[course.code] ?? [])]} />
      </div>
      </div></div>
    </SaveForm>
  );
}
