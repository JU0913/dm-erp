import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { PrintFrame } from '@/components/print/print-frame';
import { docsOf, FORMS, isForm, type FormKey } from '@/config/training-docs';
import { requireUser } from '@/lib/auth';
import { buildPage } from '@/lib/doc-engine/page';
import { corpName, renderBody } from '@/lib/doc-engine/render';
import { getSources, getTemplate } from '@/lib/documents';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { forYear, heldText, isTarget, logInput, type Session } from '@/lib/training';
import { readTraining, readTrainingFiles } from '@/lib/training-data';
import { bundle } from '@/lib/training-print';
import { Orientation } from '../print-button';

export const metadata: Metadata = { title: '교육 서류 인쇄 | 디엠 ERP' };
type Params = Promise<{ session?: string; course?: string; y?: string; forms?: string; o?: string }>;

/** 손으로 적을 자리. 줄지 않는 빈칸으로 벌린다. */
const gap = (text: string) => text.replaceAll('_', '\u00a0'.repeat(5));
const BLANK_DAY = gap('20_년_월_일');
const BLANK_TIME = gap('20_년_월_일_시_분 ~ _시_분');

async function Sheets({ searchParams }: { searchParams: Params }) {
  const params = await searchParams;
  const user = await requireUser();
  if (user.role !== 'admin') return <div className="p-8"><NoAccess /></div>;
  const supabase = await createClient();
  const today = todayInSeoul();
  const { courses, people, sessions } = await readTraining(supabase);
  const session = params.session ? sessions.find((s) => s.id === params.session) : undefined;
  const found = courses.find((c) => (session ? c.id === session.course_id : c.code === params.course));
  if (!found || (params.session && !session)) notFound();
  const wanted = Number(params.y);
  const year = session ? Number(session.held_on.slice(0, 4)) : Number.isInteger(wanted) && wanted >= 2020 && wanted <= 2100 ? wanted : Number(today.slice(0, 4));
  const course = forYear(found, year);
  const all = docsOf(course.code).forms;
  const picked = (params.forms ?? '').split(',').filter(isForm).filter((f) => all.includes(f));
  const forms = picked.length ? all.filter((f) => picked.includes(f)) : all;
  const landscape = params.o === 'l';
  const [{ companies, sites }, template, files] = await Promise.all([getSources(supabase), forms.includes('log') ? getTemplate(supabase, 'training_log') : null, session ? readTrainingFiles(supabase, { session: session.id }) : []]);
  const day = session?.held_on ?? today;
  const company = pickEffective(companies, day);
  const targets = people.filter((p) => isTarget(course, p) && p.hired_on <= day && (!p.left_on || p.left_on >= day));
  // 아직 기록하지 않은 교육은 날짜와 내용을 손으로 적을 수 있게 비워 둔다.
  const blank: Session = { id: '', course_id: course.id, status: 'planned', held_on: day, starts_at: null, ends_at: null, minutes: 0, method: '집합교육', place: '', instructor: '', content: '', materials: '', note: '', attendees: targets.map((p) => ({ id: p.id, name: p.name, minutes: 0 })) };
  let log = '';
  if (template) {
    const input = logInput(session ?? blank, course, people);
    if (!session) {
      Object.assign(input, { held: BLANK_TIME, method: null, count: `대상 ${targets.length}명 / 참석${gap('_')}명` });
      if (Array.isArray(input.people)) input.people = input.people.map((p) => ({ ...p, minutes: null }));
    }
    log = renderBody(template.body_html, template.fields_schema.map((f) => ({ ...f, required: false })), [], { company: company ?? {}, site: {}, input, issued_on: session ? day : BLANK_DAY, doc_no: '' }).replaceAll(' · </p>', '</p>');
  }
  const html = buildPage(`${course.name} 서류`, bundle(forms, {
    course, year, company: corpName(company?.legal_name ?? ''), phone: company?.phone ?? '', address: company?.hq_address || [sites.find((s) => s.status === '운영')?.address].filter(Boolean).join(' '),
    held: session ? heldText(session) : null, place: session?.place || null, count: targets.length,
    photos: files.filter((f) => f.kind === '사진').map((f) => ({ url: `/api/training-files/${f.id}`, name: f.name })),
  }, log), { landscape });
  const link = (next: FormKey[]) => { const q = new URLSearchParams(Object.entries(params).filter((e): e is [string, string] => typeof e[1] === 'string')); q.set('forms', next.join(',')); return `/print/training?${q}`; };
  return (
    <PrintFrame html={html} title={`${course.name} 서류`} landscape={landscape}>
      <span className="text-sm font-semibold">{course.name}</span>
      <span className="flex flex-wrap gap-1.5" role="group" aria-label="인쇄할 서류">
        {all.map((f) => {
          const on = forms.includes(f);
          const next = on ? forms.filter((x) => x !== f) : all.filter((x) => x === f || forms.includes(x));
          return next.length ? <Link key={f} replace href={link(next)} aria-pressed={on} role="button" className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm ${on ? 'border-orange-600 bg-orange-50 font-medium text-orange-800' : 'border-stone-300 text-stone-500'}`}>{on ? '✓ ' : ''}{FORMS[f]}</Link>
            : <span key={f} className="inline-flex min-h-9 items-center rounded-full border border-orange-600 bg-orange-50 px-3 text-sm font-medium text-orange-800">✓ {FORMS[f]}</span>;
        })}
      </span>
      <Orientation landscape={landscape} />
      {forms.includes('poster') && <span className="basis-full text-center text-sm text-stone-600">글을 눌러 고친 뒤 인쇄할 수 있습니다. 고친 내용은 저장되지 않습니다.</span>}
    </PrintFrame>
  );
}

export default function PrintTrainingPage(props: { searchParams: Params }) {
  return <Suspense fallback={<p className="p-8 text-sm">불러오는 중…</p>}><Sheets {...props} /></Suspense>;
}
