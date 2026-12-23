import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { readAccidentYears } from '@/lib/accident-data';
import { createClient } from '@/lib/supabase/server';
import { targetOf, WORK_KINDS, type Course, type Person } from '@/lib/training';
import { readYearChecks, readCourses, readPeople } from '@/lib/training-data';
import { saveCleanYear, saveCourse, saveTargets } from '../actions';

export const metadata: Metadata = { title: '교육 대상·기준 | 디엠 ERP' };
const FLAGS = [['privacy', '개인정보 취급'], ['pension', '퇴직연금 가입'], ['exempt', '교육에서 뺌']] as const;

/** 넓은 화면에서는 직원 한 명이 한 줄인 표, 좁은 화면에서는 이름 아래에 칸을 쌓는다. */
const COLUMNS = '@[40rem]:grid-cols-[minmax(0,1fr)_6.5rem_8.5rem_8.5rem_3.5rem_3.5rem_3.5rem] @[40rem]:gap-x-2';
const caption = 'text-stone-600 @[40rem]:sr-only';
const cell = `${input} @[40rem]:px-2`;

function PersonRow({ person: p, today }: { person: Person; today: string }) {
  const flags = targetOf(p);
  return (
    <div role="group" aria-labelledby={`person-${p.id}`} className={`grid grid-cols-1 gap-3 py-4 text-sm @md:grid-cols-3 @[40rem]:items-center @[40rem]:py-2 ${COLUMNS}`}>
      <p id={`person-${p.id}`} className="min-w-0 font-semibold @md:col-span-3 @[40rem]:col-span-1">{p.name} <span className="font-normal text-stone-500 @[40rem]:block @[40rem]:text-xs">{[p.department, p.position].filter(Boolean).join(' ')}</span></p>
      <label className="block space-y-1"><span className={caption}>근무 구분</span>
        <select name={`kind:${p.id}`} defaultValue={p.target?.work_kind ?? ''} className={cell}>
          <option value="">정하지 않음</option>{WORK_KINDS.map((k) => <option key={k}>{k}</option>)}
        </select>
      </label>
      <label className="block space-y-1"><span className={caption}>관리감독자 지정일</span><input name={`supervisor:${p.id}`} type="date" max={today} defaultValue={p.target?.supervisor_on ?? ''} className={cell} /></label>
      <label className="block space-y-1"><span className={caption}>환경기술인 임명일</span><input name={`env:${p.id}`} type="date" max={today} defaultValue={p.target?.env_on ?? ''} className={cell} /></label>
      <div className="flex flex-wrap gap-x-5 @md:contents">
        {FLAGS.map(([key, name]) => (
          <label key={key} className="flex min-h-11 items-center gap-2 @[40rem]:justify-center"><input type="checkbox" name={`${key}:${p.id}`} defaultChecked={flags[key]} className="size-5 shrink-0 accent-orange-600" /><span className="@[40rem]:sr-only">{name}</span></label>
        ))}
      </div>
    </div>
  );
}

function CourseRow({ course }: { course: Course }) {
  return (
    <details className="py-1">
      <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm">
        <span className="font-medium">{course.name}</span>
        <span className="shrink-0 text-stone-500">{!course.is_active ? '안 함' : course.plan_month ? `${course.plan_month}월에` : '사용'}</span>
      </summary>
      <div className="space-y-3 pb-3">
        <p className="text-sm text-stone-600">{course.guide}{course.law && ` (${course.law})`}</p>
        <SaveForm action={saveCourse} submitLabel="저장">
          <input type="hidden" name="id" value={course.id} />
          {course.cycle === 'year' && (
            <label className="block space-y-1.5 text-sm font-medium"><span>해마다 교육할 달</span>
              <select name="plan_month" defaultValue={course.plan_month ?? 6} className={input}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i + 1}>{i + 1}월</option>)}</select>
            </label>
          )}
          <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="is_active" defaultChecked={course.is_active} className="size-5 accent-orange-600" />이 교육을 챙깁니다 (현황과 할 일에 나옴)</label>
        </SaveForm>
      </div>
    </details>
  );
}

async function Settings() {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const supabase = await createClient();
  const today = todayInSeoul();
  const [courses, all, checks, accidents] = await Promise.all([readCourses(supabase), readPeople(supabase), readYearChecks(supabase), readAccidentYears(supabase)]);
  const thisYear = Number(today.slice(0, 4));
  const people = all.filter((p) => !p.left_on || p.left_on >= today);
  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="mb-6 text-2xl font-bold">교육 대상·기준</h1>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section className={card}>
          <h2 className="font-semibold">직원별 구분 {people.length}명</h2>
          <ul className="mb-4 mt-2 list-disc space-y-1 pl-5 text-sm text-stone-600">
            <li><strong>근무 구분</strong>: 안전보건교육이 반기에 현장직 12시간, 사무직 6시간입니다. 대표는 안전보건교육 대상이 아닙니다. 직원 화면에서 정한 것과 같은 값입니다.</li>
            <li><strong>개인정보 취급·퇴직연금 가입</strong>: 빠뜨리지 않도록 처음에는 켜져 있습니다. 해당하지 않으면 끄세요.</li>
            <li><strong>관리감독자 지정일</strong>: 지정한 사람만 적습니다. 적으면 직원 정기교육 대신 해마다 16시간 교육을 챙깁니다.</li>
            <li><strong>환경기술인 임명일</strong>: 임명된 사람만 적습니다. 임명일부터 1년 안에 첫 교육을, 그 뒤 3년마다 챙깁니다. 이미 받은 교육은 교육 기록에 적으세요.</li>
            <li><strong>교육에서 뺌</strong>: 장기 휴직처럼 교육할 수 없는 동안만 켜고, 돌아오면 끄세요.</li>
          </ul>
          {people.length === 0 ? <p className="text-sm text-stone-500">등록한 직원이 없습니다.</p> : (
            <SaveForm action={saveTargets} submitLabel="직원 구분 저장" sticky>
              <div className="@container">
                <div aria-hidden className={`sticky top-14 z-10 hidden items-end border-b border-stone-300 bg-white py-2 text-xs font-medium text-stone-600 @[40rem]:grid ${COLUMNS}`}>
                  <span>직원</span><span>근무 구분</span><span>관리감독자 지정일</span><span>환경기술인 임명일</span>
                  {FLAGS.map(([key, name]) => <span key={key} className="text-center">{name}</span>)}
                </div>
                <div className="divide-y divide-stone-200">{people.map((p) => <PersonRow key={p.id} person={p} today={today} />)}</div>
              </div>
            </SaveForm>
          )}
        </section>
        <div className="space-y-6">
        <section className={card}>
          <h2 className="font-semibold">산재가 없었던 해의 시간 감면</h2>
          <p className="mb-2 mt-1 text-sm text-stone-600">전년도에 산재가 <strong>한 건도 없었을 때만</strong> 그해의 정기 안전보건교육(근로자, 관리감독자)을 절반까지 줄일 수 있습니다. 해가 바뀐 뒤 <a href="https://portal.kosha.or.kr/" target="_blank" rel="noreferrer" className="font-medium text-orange-700 underline">산업안전포털</a>의 <strong>사업장 산업재해 현황 조회</strong>에서 전년도 결과를 확인하고, 화면을 저장하거나 인쇄해 보관하세요.</p>
          <p className="mb-2 text-sm text-stone-500">산업재해율 확인서(조회결과) 발급은 2026년 12월 18일에 끝났습니다. 아직 승인되지 않은 산재는 조회에 안 나올 수 있으니 회사의 사고 기록과도 맞춰 보세요.</p>
          <p className="mb-2 text-sm text-stone-600">산재는 여기가 아니라 <Link href="/safety/accidents" className="font-medium text-orange-700 underline">산업재해</Link>에 한 건씩 적습니다. 적은 건수가 아래에 자동으로 나옵니다.</p>
          <div className="divide-y divide-stone-100">
            {[thisYear, thisYear + 1].map((year) => {
              const check = checks.find((c) => c.year === year);
              const count = accidents.get(year - 1);
              if (count) return (
                <div key={year} className="py-3 text-sm">
                  <p className="flex items-center justify-between gap-3"><span className="font-medium">{year}년 교육</span><span className="text-stone-500">원래 시간</span></p>
                  <p className="mt-1 text-stone-600">{year - 1}년 산재 <strong>{count}건</strong>이 기록되어 줄일 수 없습니다.</p>
                </div>
              );
              return (
                <details key={year} className="py-1">
                  <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm"><span className="font-medium">{year}년 교육</span><span className="text-stone-500">{check?.no_accident ? '절반으로 줄임' : '원래 시간'}</span></summary>
                  <div className="pb-3">
                    <SaveForm action={saveCleanYear} submitLabel="저장">
                      <input type="hidden" name="year" value={year} />
                      <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name="no_accident" defaultChecked={check?.no_accident} className="size-5 shrink-0 accent-orange-600" />{year - 1}년 1월부터 12월까지 산재가 한 건도 없었습니다</label>
                      <label className="block space-y-1.5 text-sm font-medium"><span>산재 현황을 조회한 날</span><input name="checked_on" type="date" max={today} defaultValue={check?.checked_on ?? ''} className={input} /></label>
                      <label className="block space-y-1.5 text-sm font-medium"><span>증빙 보관 위치</span><input name="evidence" maxLength={200} defaultValue={check?.evidence} placeholder="예: 07_산업안전보건 폴더, 교육 기록철" className={input} /></label>
                    </SaveForm>
                  </div>
                </details>
              );
            })}
          </div>
        </section>
        <section className={card}>
          <h2 className="mb-2 font-semibold">교육 종류 {courses.length}개</h2>
          <div className="divide-y divide-stone-100">{courses.map((c) => <CourseRow key={c.id} course={c} />)}</div>
        </section>
        </div>
      </div>
    </div>
  );
}

export default function TrainingSettingsPage() {
  return <Loading><Settings /></Loading>;
}
