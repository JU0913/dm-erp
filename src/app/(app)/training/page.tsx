import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Rules } from '@/components/ui/rules';
import { listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { primaryButton } from '@/components/ui/styles';
import { TRAINING_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { forYear, heldText, hours, isTarget, progressText, SECTIONS, TRAINING_START, yearGroups, type Course, type Group, type Person, type Session } from '@/lib/training';
import { readTraining } from '@/lib/training-data';
import { Stepper } from '../hr/leave/leave-header';

export const metadata: Metadata = { title: '교육 현황 | 디엠 ERP' };
const PATH = '/training';
const START = Number(TRAINING_START.slice(0, 4));
/** ERP를 쓰기 시작한 해. 그 해에 적은 기록도 볼 수 있게 한다. */
const FIRST = START - 1;
type Params = Promise<{ y?: string; id?: string }>;

const CYCLE: Record<Course['cycle'], string> = { half: '반기마다', year: '해마다', anniversary: '지정일부터 해마다', hire: '입사할 때', event: '필요할 때', renew: '임명 뒤 1년 안, 그 뒤 3년마다' };
function rule(c: Course): string {
  const time = !c.field_minutes ? '1회' : c.field_minutes === c.office_minutes ? hours(c.field_minutes) : `현장직 ${hours(c.field_minutes)}, 사무직 ${hours(c.office_minutes)}`;
  return `${CYCLE[c.cycle]} ${time}`;
}

function CourseDetail({ course, groups, sessions, year, noTarget, halved }: { halved: boolean; course: Course; groups: Group[]; sessions: Session[]; year: number; noTarget: boolean }) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold">{course.name}</h2>
        <p className="mt-1 text-sm text-stone-600">{rule(course)}{halved && ' (전년도 무재해로 절반)'}{course.law && ` · ${course.law}`}</p>
      </div>
      <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">{course.guide}</p>
      <Rules rules={TRAINING_RULES[course.code]} open />
      {noTarget && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          대상으로 정한 직원이 없습니다. <Link href="/training/settings" className="font-medium underline">교육 대상·기준</Link>에서 해당하는 직원을 골라 주세요.
        </p>
      )}
      <Link href={`/training/sessions?new&course=${course.code}`} className={primaryButton}>교육 기록하기</Link>
      {course.audience === 'env' && <p className="text-sm"><Link href="/documents/new?template=env_appointment" className="inline-flex min-h-11 items-center font-medium text-orange-700 underline">환경기술인 임명장 만들기</Link></p>}
      {groups.map((g) => {
        const done = g.rows.filter((r) => r.done).length;
        return (
          <section key={`${g.period.key}-${g.rows[0]?.person.id}`}>
            <h3 className="mb-1 font-semibold">{g.label} · {g.rows.length}명 중 {done}명 마침</h3>
            <ul className="divide-y divide-stone-100 text-sm">
              {[...g.rows].sort((a, b) => Number(a.done) - Number(b.done)).map((r) => (
                <li key={r.person.id} className="flex items-center justify-between gap-3 py-2">
                  <span>{r.person.name}{!r.person.target && <span className="text-orange-700"> (구분 전)</span>}</span>
                  <span className={r.done ? 'text-green-700' : 'text-stone-600'}>{r.done && '✓ '}{progressText(r)}</span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      <section>
        <h3 className="mb-1 font-semibold">{year}년에 한 교육 {sessions.length}회</h3>
        {sessions.length === 0 && <p className="text-sm text-stone-500">아직 기록이 없습니다.</p>}
        <ul className="divide-y divide-stone-100 text-sm">
          {sessions.map((s) => (
            <li key={s.id}><Link href={`/training/sessions?id=${s.id}`} className="block min-h-11 py-2.5 text-orange-700 hover:underline">{heldText(s)} · {s.attendees.length}명{s.status === 'planned' && ' (예정)'}</Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}

function summary(course: Course, groups: Group[], people: Person[], held: number, today: string): { note?: string; badge: string } {
  if (course.cycle === 'event') return { badge: `${held}회` };
  if (!people.some((p) => isTarget(course, p))) return { badge: '대상 입력 필요' };
  const now = course.cycle === 'half' ? groups.find((g) => g.period.to >= today) ?? groups.at(-1) : undefined;
  const rows = (now ? [now] : groups).flatMap((g) => g.rows);
  if (!rows.length) return { badge: '대상 없음' };
  const left = rows.filter((r) => !r.done).length;
  return { note: now?.label, badge: left ? `${rows.length}명 중 ${left}명 남음` : '모두 마침' };
}

async function Training({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const wanted = Number(params.y);
  const year = Number.isInteger(wanted) && wanted >= FIRST && wanted <= 2100 ? wanted : Math.max(START, Number(today.slice(0, 4)));
  const { courses, people, sessions } = await readTraining(await createClient());
  const active = courses.filter((c) => c.is_active);
  const view = active.map((course) => ({
    course: forYear(course, year), groups: yearGroups(course, people, sessions, year, today),
    sessions: sessions.filter((s) => s.course_id === course.id && s.held_on.startsWith(`${year}-`)),
  }));
  const selected = view.find((v) => v.course.code === params.id);
  const unknown = people.filter((p) => !p.target && (!p.left_on || p.left_on >= today)).length;
  const href = (y: number) => ({ href: `${PATH}?y=${y}${selected ? `&id=${selected.course.code}` : ''}`, label: `${y}년` });
  return (
    <SplitView
      title="교육 현황"
      description="누가 어떤 교육을 아직 받지 않았는지 보여줍니다. 기한은 할 일에 자동으로 나옵니다."
      actions={<Stepper label={`${year}년`} prev={year > FIRST ? href(year - 1) : undefined} next={year < 2100 ? href(year + 1) : undefined} />}
      backHref={`${PATH}?y=${year}`}
      detail={selected && <CourseDetail key={selected.course.id} {...selected} year={year} halved={Boolean(active.find((c) => c.id === selected.course.id)?.halved?.includes(year))} noTarget={selected.course.cycle !== 'event' && !people.some((p) => isTarget(selected.course, p))} />}
      list={
        <>
          {year < START && (
            <p className="rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900">
              <strong>{year}년은 ERP에 적은 교육만 셉니다.</strong> 그 전에 한 교육은 엑셀 통합관리 파일에 있으니, 남은 시간은 엑셀과 함께 보세요.
            </p>
          )}
          {unknown > 0 && (
            <div className="space-y-3 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-900">
              <p><strong>{unknown}명의 교육 구분이 비어 있습니다.</strong> 정할 때까지 현장직으로 보고 모든 교육의 대상으로 셉니다.</p>
              <Link href="/training/settings" className={primaryButton}>현장직·사무직 구분하기</Link>
            </div>
          )}
          {SECTIONS.map((section) => {
            const rows = view.filter((v) => v.course.section === section);
            return rows.length > 0 && (
              <section key={section}>
                <h2 className="mb-3 font-semibold">{section}</h2>
                <ul className={listBox}>
                  {rows.map(({ course, groups, sessions: held }) => (
                    <ListLink key={course.id} href={`${PATH}?y=${year}&id=${course.code}`} selected={course.id === selected?.course.id} title={course.name} sub={rule(course)}
                      {...summary(course, groups, people, held.filter((s) => s.status === 'done').length, today)} />
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      }
    />
  );
}

export default function TrainingPage(props: { searchParams: Params }) {
  return <Loading><Training {...props} /></Loading>;
}
