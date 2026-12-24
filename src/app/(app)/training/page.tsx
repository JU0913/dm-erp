import { Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Rules } from '@/components/ui/rules';
import { listBox, Loading, SlimLink, SplitView } from '@/components/ui/split-view';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { FileRow } from '@/components/training/session-files';
import { UploadFiles } from '@/components/training/upload-files';
import { docsOf, missingProofs } from '@/config/training-docs';
import { TRAINING_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { forYear, heldText, hours, isTarget, progressText, SECTIONS, TRAINING_START, yearGroups, type Course, type Group, type Person, type Progress, type Session } from '@/lib/training';
import type { TrainingFile } from '@/lib/training-files';
import { readTraining, readTrainingFiles } from '@/lib/training-data';
import { Stepper } from '../hr/leave/leave-header';
import { SessionForm } from './sessions/session-form';

export const metadata: Metadata = { title: '교육 현황 | 디엠 ERP' };
const PATH = '/training';
const START = Number(TRAINING_START.slice(0, 4));
/** ERP를 쓰기 시작한 해. 그 해에 적은 기록도 볼 수 있게 한다. */
const FIRST = START - 1;
type Params = Promise<{ y?: string; id?: string; rec?: string }>;

const CYCLE: Record<Course['cycle'], string> = { half: '반기마다', year: '해마다', anniversary: '지정일부터 해마다', hire: '입사할 때', event: '필요할 때', renew: '임명 뒤 1년 안, 그 뒤 3년마다' };
function rule(c: Course): string {
  const time = !c.field_minutes ? '1회' : c.field_minutes === c.office_minutes ? hours(c.field_minutes) : `현장직 ${hours(c.field_minutes)}, 사무직 ${hours(c.office_minutes)}`;
  return `${CYCLE[c.cycle]} ${time}`;
}

const short = (minutes: number) => String(Math.round((minutes / 60) * 10) / 10);
/** 한 사람의 이수 상태를 가장 짧게. 시간 기준이 있으면 '받은 시간/채울 시간'. */
const mark = (r: Progress) => (r.required ? (r.done && r.minutes < r.required ? '자료' : `${short(r.minutes)}/${short(r.required)}`) : r.done ? '받음' : '아직');

/** 사람마다 한 줄. 상반기와 하반기를 나란히 놓고, 칸이 넓으면 여러 단으로 나눈다. */
function PeopleGrid({ groups }: { groups: Group[] }) {
  const people = new Map(groups.flatMap((g) => g.rows.map((r) => [r.person.id, r.person])));
  const halves = groups.length === 2 && groups.every((g) => /반기$/.test(g.label));
  return (
    <div className="@container">
      <ul className="grid gap-x-6 text-sm @md:grid-cols-2 @3xl:grid-cols-3">
        {[...people.values()].map((p) => (
          <li key={p.id} className="flex min-h-8 items-center gap-2 border-b border-stone-100 py-1">
            <span className="w-16 shrink-0 truncate" title={p.name}>{p.name}</span>
            {groups.map((g) => {
              const r = g.rows.find((x) => x.person.id === p.id);
              if (!r) return halves ? <span key={g.period.key} className="flex-1 text-center text-stone-300">-</span> : null;
              return (
                <span key={g.period.key} title={`${g.label} ${progressText(r)}`} className={`flex-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-center text-xs tabular-nums ${r.done ? 'bg-green-100 text-green-800' : r.minutes ? 'bg-amber-100 text-amber-900' : 'bg-stone-100 text-stone-600'}`}>
                  {halves && <span className="mr-1 opacity-70">{g.label.slice(-3, -2)}</span>}{r.done && '✓ '}{mark(r)}
                </span>
              );
            })}
          </li>
        ))}
      </ul>
    </div>
  );
}

function CourseDetail({ course, groups, sessions, files, year, noTarget, halved }: { halved: boolean; course: Course; groups: Group[]; sessions: Session[]; files: TrainingFile[]; year: number; noTarget: boolean }) {
  const docs = docsOf(course.code);
  const materials = files.filter((f) => f.kind === '교육자료');
  const unassigned = [...new Set(groups.flatMap((g) => g.rows.filter((r) => !r.person.target).map((r) => r.person.name)))];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-lg font-bold">{course.name}</h2>
          <p className="text-sm text-stone-600">{rule(course)}{halved && ' (전년도 무재해로 절반)'}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/print/training?course=${course.code}&y=${year}`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />서류 한번에 인쇄</a>
          <Link href={`${PATH}?y=${year}&id=${course.code}&rec`} className={primaryButton}>교육 기록하기</Link>
        </div>
      </div>
      <ol className="flex flex-wrap gap-x-5 gap-y-1 rounded-xl bg-stone-50 px-4 py-2.5 text-sm text-stone-700">{docs.steps.map((s, i) => <li key={s}><strong className="mr-1 text-orange-700">{i + 1}</strong>{s}</li>)}</ol>
      {docs.note && <p className="rounded-xl bg-amber-50 px-4 py-2.5 text-sm text-amber-900">{docs.note.text} {docs.note.href && <a href={docs.note.href} target="_blank" rel="noreferrer" className="font-medium underline">{docs.note.label}</a>}</p>}
      {noTarget && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          대상으로 정한 직원이 없습니다. <Link href="/training/settings" className="font-medium underline">교육 대상·기준</Link>에서 해당하는 직원을 골라 주세요.
        </p>
      )}
      {groups.length > 0 && (
        <section aria-label="인원별 이수">
          <div className="mb-1 flex flex-wrap items-baseline gap-x-4 gap-y-1">
            {groups.map((g) => <h3 key={`${g.period.key}-${g.rows[0]?.person.id}`} className="text-sm font-semibold">{g.label} · {g.rows.length}명 중 {g.rows.filter((r) => r.done).length}명 마침</h3>)}
            {groups.some((g) => g.rows.some((r) => r.required)) && <span className="text-xs text-stone-500">받은 시간/채울 시간</span>}
          </div>
          <PeopleGrid groups={groups} />
          {unassigned.length > 0 && <p className="mt-1.5 text-xs text-orange-700">현장직·사무직 구분 전: {unassigned.join(', ')}</p>}
        </section>
      )}
      <div className="grid gap-x-6 gap-y-4 xl:grid-cols-2">
        <section>
          <h3 className="mb-1 text-sm font-semibold">{year}년에 한 교육 {sessions.length}회</h3>
          {sessions.length === 0 && <p className="text-sm text-stone-500">아직 기록이 없습니다.</p>}
          <ul className="divide-y divide-stone-100 text-sm">
            {sessions.map((s) => {
              const missing = s.status === 'done' ? missingProofs(course.code, files.filter((f) => f.session_id === s.id)) : [];
              return <li key={s.id}><Link href={`/training/sessions?id=${s.id}`} className="flex min-h-9 items-center justify-between gap-2 py-1 text-orange-700 hover:underline"><span>{heldText(s)} · {s.attendees.length}명{s.status === 'planned' && ' (예정)'}</span>{missing.length > 0 && <span className="shrink-0 text-xs text-stone-500">{missing.join('·')} 없음</span>}</Link></li>;
            })}
          </ul>
        </section>
        <section>
          <h3 className="mb-1 text-sm font-semibold">교육자료 {materials.length}개</h3>
          {materials.length > 0 && <ul className="mb-2 divide-y divide-stone-100">{materials.map((f) => <FileRow key={f.id} file={f} />)}</ul>}
          <UploadFiles kind="교육자료" id={course.id} label="교육자료 올리기" />
          <p className="mt-1 text-xs text-stone-500">PDF, 파워포인트, 한글, 동영상(MP4) 등 한 개에 50MB까지</p>
        </section>
      </div>
      <Rules rules={[{ text: course.guide, law: course.law || undefined }, ...(TRAINING_RULES[course.code] ?? [])]} />
      {course.audience === 'env' && <p className="text-sm"><Link href="/documents/new?template=env_appointment" className="inline-flex min-h-9 items-center font-medium text-orange-700 underline">환경기술인 임명장 만들기</Link></p>}
    </div>
  );
}

/** 목록에 짧게 적는 상태. 반기 교육은 지금 반기만 센다. */
function summary(course: Course, groups: Group[], people: Person[], held: number, today: string): string {
  if (course.cycle === 'event') return `${held}회`;
  if (!people.some((p) => isTarget(course, p))) return '대상 입력 필요';
  const now = course.cycle === 'half' ? groups.find((g) => g.period.to >= today) ?? groups.at(-1) : undefined;
  const rows = (now ? [now] : groups).flatMap((g) => g.rows);
  if (!rows.length) return '대상 없음';
  const left = rows.filter((r) => !r.done).length;
  return left ? `${left}명 남음` : '모두 마침';
}

async function Training({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const wanted = Number(params.y);
  const year = Number.isInteger(wanted) && wanted >= FIRST && wanted <= 2100 ? wanted : Math.max(START, Number(today.slice(0, 4)));
  const supabase = await createClient();
  const { courses, people, sessions } = await readTraining(supabase);
  const active = courses.filter((c) => c.is_active);
  const view = active.map((course) => ({
    course: forYear(course, year), groups: yearGroups(course, people, sessions, year, today),
    sessions: sessions.filter((s) => s.course_id === course.id && s.held_on.startsWith(`${year}-`)),
  }));
  const chosen = view.find((v) => v.course.code === params.id);
  // 처음 열면 아직 남은 첫 교육을 오른쪽에 바로 보여준다.
  const selected = chosen ?? view.find((v) => v.groups.some((g) => g.rows.some((r) => !r.done))) ?? view[0];
  const files = selected ? await readTrainingFiles(supabase, { course: selected.course.id }) : [];
  const unknown = people.filter((p) => !p.target && (!p.left_on || p.left_on >= today)).length;
  const href = (y: number) => ({ href: `${PATH}?y=${y}${chosen ? `&id=${chosen.course.code}` : ''}`, label: `${y}년` });
  return (
    <SplitView
      title="교육 현황"
      wide
      preset={!chosen}
      actions={<Stepper label={`${year}년`} prev={year > FIRST ? href(year - 1) : undefined} next={year < 2100 ? href(year + 1) : undefined} />}
      backHref={`${PATH}?y=${year}`}
      detail={selected && (params.rec !== undefined ? (
        <div key={`rec-${selected.course.id}`}>
          <div className="mb-3 flex items-center justify-between gap-3"><h2 className="text-lg font-bold">교육 기록하기</h2><Link href={`${PATH}?y=${year}&id=${selected.course.code}`} className="inline-flex min-h-10 items-center text-sm text-stone-600 hover:underline">닫기</Link></div>
          <SessionForm courses={active} people={people} today={today} courseId={selected.course.id} />
        </div>
      ) : <CourseDetail key={selected.course.id} {...selected} files={files} year={year} halved={Boolean(active.find((c) => c.id === selected.course.id)?.halved?.includes(year))} noTarget={selected.course.cycle !== 'event' && !people.some((p) => isTarget(selected.course, p))} />)}
      list={
        <div className="!grow-0 space-y-3 fit:space-y-1.5">
          {year < START && (
            <p className="rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <strong>{year}년은 ERP에 적은 교육만 셉니다.</strong> 그 전에 한 교육은 엑셀 통합관리 파일에 있으니, 남은 시간은 엑셀과 함께 보세요.
            </p>
          )}
          {unknown > 0 && (
            <div className="space-y-2 rounded-2xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
              <p><strong>{unknown}명의 교육 구분이 비어 있습니다.</strong> 정할 때까지 현장직으로 보고 모든 교육의 대상으로 셉니다.</p>
              <Link href="/training/settings" className={primaryButton}>현장직·사무직 구분하기</Link>
            </div>
          )}
          {SECTIONS.map((section) => {
            const rows = view.filter((v) => v.course.section === section);
            return rows.length > 0 && (
              <section key={section}>
                <h2 className="mb-1 px-1 text-xs font-semibold text-stone-500">{section}</h2>
                <ul className={listBox}>
                  {rows.map(({ course, groups, sessions: held }) => (
                    <SlimLink key={course.id} href={`${PATH}?y=${year}&id=${course.code}`} selected={course.id === selected?.course.id} title={course.name} badge={summary(course, groups, people, held.filter((s) => s.status === 'done').length, today)} />
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      }
    />
  );
}

export default function TrainingPage(props: { searchParams: Params }) {
  return <Loading><Training {...props} /></Loading>;
}
