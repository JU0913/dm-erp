import { Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { SessionFiles } from '@/components/training/session-files';
import { ConfirmButton } from '@/components/ui/save-form';
import { listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { docsOf, FORMS } from '@/config/training-docs';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { readSourceDocument } from '@/lib/task-data';
import { countedIn, HANDOUT, heldText, hours, isSlot, METHOD_LABEL, planOf, sessionKey, type Course, type Session } from '@/lib/training';
import { readTraining, readTrainingFiles } from '@/lib/training-data';
import { deleteSession } from '../actions';
import { SessionForm } from './session-form';

export const metadata: Metadata = { title: '교육 기록 | 디엠 ERP' };
const PATH = '/training/sessions';
type Params = Promise<{ id?: string; new?: string; edit?: string; course?: string; slot?: string }>;

async function Detail({ session, course, today }: { session: Session; course: Course; today: string }) {
  const supabase = await createClient();
  const docs = docsOf(course.code);
  const usesLog = docs.forms.includes('log');
  const [doc, files] = await Promise.all([usesLog ? readSourceDocument(supabase, sessionKey(session.id)) : null, readTrainingFiles(supabase, { session: session.id })]);
  const names = (session.method === HANDOUT && docs.handout) || { day: '일시', place: '장소', people: session.method === HANDOUT ? '자료 받은 사람' : '참석한 사람' };
  const planned = session.status === 'planned';
  const handout = session.method === HANDOUT;
  const facts = [
    [names.day, heldText(session)], ['방법', METHOD_LABEL[session.method]], [names.place, session.place], ['강사', session.instructor], ['교육 내용', session.content], ['사용 자료', session.materials], ['메모', session.note],
  ].filter(([, value]) => value);
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-bold">{course.name}{planned && ' (예정)'}</h2>
        <dl className="mt-2 divide-y divide-stone-100 text-sm">
          {facts.map(([name, value]) => <div key={name} className="grid grid-cols-[6rem_1fr] gap-3 py-2.5"><dt className="text-stone-500">{name}</dt><dd className="whitespace-pre-wrap">{value}</dd></div>)}
        </dl>
      </div>
      {planned && (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {session.held_on > today ? '서류를 미리 인쇄해 두세요. ' : ''}교육을 마치면 <strong>수정</strong>을 눌러 실제 참석한 사람으로 맞추고, 진행 상태를 <strong>실시함</strong>으로 바꾸세요. 그래야 이수로 셉니다.
        </p>
      )}
      {!planned && (
        <p className="rounded-xl bg-green-50 px-4 py-3 text-sm text-green-900">
          <strong>{countedIn(course, session.held_on)}</strong> 이수로 셌습니다. <Link href={`/training?y=${session.held_on.slice(0, 4)}&id=${course.code}`} className="font-medium underline">교육 현황에서 보기</Link>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <a href={`/print/training?session=${session.id}`} target="_blank" className={primaryButton}><Printer aria-hidden className="size-4" />서류 한번에 인쇄</a>
        {usesLog && (doc ? <Link href={`/documents?id=${doc.id}`} className={secondaryButton}>{doc.status === 'draft' ? '작성 중인 교육일지 열기' : '교육일지 열기 · 인쇄'}</Link>
          : <Link href={`/documents/new?training=${session.id}`} className={secondaryButton}>교육일지·서명부 만들기</Link>)}
        <Link href={`${PATH}?id=${session.id}&edit`} className={secondaryButton}>수정</Link>
        <ConfirmButton action={deleteSession} id={session.id} label="삭제" question="이 교육 기록을 삭제할까요? 이수로 센 것도 함께 빠집니다." />
      </div>
      <p className="text-xs text-stone-500">한번에 인쇄: {docs.forms.map((f) => FORMS[f]).join(', ')}</p>
      <SessionFiles sessionId={session.id} code={course.code} files={files} />
      {doc && <p className="text-sm text-stone-500">교육일지를 만든 뒤에 기록을 고쳤다면 교육일지도 맞춰 주세요. 발행한 문서는 개정본을 만들어 고칩니다.</p>}
      <section>
        <h3 className="mb-1 font-semibold">{planned && !handout ? '참석 예정' : names.people} {session.attendees.length}명</h3>
        <ul className="grid gap-x-6 text-sm sm:grid-cols-2 xl:grid-cols-3">
          {session.attendees.map((a) => <li key={a.id} className="flex justify-between gap-3 border-b border-stone-100 py-1.5"><span>{a.name}</span>{!handout && <span className="text-stone-600">{hours(a.minutes)}</span>}</li>)}
        </ul>
      </section>
    </div>
  );
}

async function Sessions({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const today = todayInSeoul();
  const { courses, people, sessions, plans } = await readTraining(await createClient());
  const byId = new Map(courses.map((c) => [c.id, c]));
  const selected = sessions.find((s) => s.id === params.id);
  const choices = courses.filter((c) => c.is_active || c.id === selected?.course_id);
  const wanted = courses.find((c) => c.code === params.course);
  const slot = wanted && params.slot && isSlot(params.slot) ? params.slot : undefined;
  const detail = params.new !== undefined ? (
    <><h2 className="mb-4 text-lg font-bold">교육 기록하기</h2><SessionForm key={`new-${params.course}-${slot}`} courses={choices} people={people} today={today} courseId={wanted?.id} slot={slot} plan={slot ? planOf(plans, wanted!.id, slot) : undefined} /></>
  ) : selected && params.edit !== undefined ? (
    <><h2 className="mb-4 text-lg font-bold">교육 기록 수정</h2><SessionForm key={selected.id} courses={choices} people={people} today={today} session={selected} /></>
  ) : selected && <Detail key={selected.id} session={selected} course={byId.get(selected.course_id)!} today={today} />;
  const planned = sessions.filter((s) => s.status === 'planned').reverse();
  const years = [...new Set(sessions.filter((s) => s.status === 'done').map((s) => s.held_on.slice(0, 4)))];
  const list = (title: string, items: Session[]) => (
    <section key={title}>
      <h2 className="mb-3 font-semibold">{title} {items.length}회</h2>
      <ul className={listBox}>
        {items.map((s) => (
          <ListLink key={s.id} href={`${PATH}?id=${s.id}`} selected={s.id === selected?.id} title={byId.get(s.course_id)!.name} sub={heldText(s)}
            badge={s.status === 'planned' && s.held_on < today ? '입력 필요' : `${s.attendees.length}명`} />
        ))}
      </ul>
    </section>
  );
  return (
    <SplitView
      title="교육 기록"
      description="교육할 때마다 한 건씩 적습니다. 미리 예정으로 적어 두고 서류를 인쇄할 수도 있습니다."
      wide
      actions={<Link href={`${PATH}?new`} className={primaryButton}>교육 기록하기</Link>}
      backHref={PATH}
      detail={detail}
      list={
        sessions.length === 0 ? <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">아직 교육 기록이 없습니다.</p> : (
          <>
            {planned.length > 0 && list('예정', planned)}
            {years.map((y) => list(`${y}년에 한 교육`, sessions.filter((s) => s.status === 'done' && s.held_on.startsWith(y))))}
          </>
        )
      }
    />
  );
}

export default function SessionsPage(props: { searchParams: Params }) {
  return <Loading><Sessions {...props} /></Loading>;
}
