import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { PrintFrame } from '@/components/print/print-frame';
import { secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { basicHandout, deptsOf, statistics } from '@/lib/msk';
import { readFormArt, readMskAnswers, readPlace, readStaff, readSurvey } from '@/lib/msk-data';
import { handout, mskPage, report, symptoms } from '@/lib/msk-print';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: '근골격계 조사 인쇄 | 디엠 ERP' };
type Params = Promise<{ id?: string; part?: string; blank?: string }>;
const PARTS = { report: '보고서 전체', symptom: '증상조사표', handout: '교육자료' } as const;

async function Sheets({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <div className="p-8"><NoAccess /></div>;
  const { id = '', part: wanted = 'report', blank = '0' } = await searchParams;
  const part = Object.hasOwn(PARTS, wanted) ? (wanted as keyof typeof PARTS) : 'report';
  const supabase = await createClient();
  const survey = await readSurvey(supabase, id);
  if (!survey) notFound();
  const c = survey.content;
  const today = todayInSeoul();
  const place = await readPlace(supabase, c.on || today);
  const extra = Math.min(20, Math.max(0, Number(blank) || 0));
  let body: string;
  let locked = false;
  if (part === 'symptom') body = symptoms(c.targets, extra, place.site);
  else if (part === 'handout') body = handout(c.education.handout ?? basicHandout(c), c.year, place.company, place.site);
  else {
    const [answers, staff, art] = await Promise.all([readMskAnswers(supabase, survey.id), readStaff(supabase, today), readFormArt(supabase)]);
    locked = answers === null;
    const counted = answers?.filter((a) => c.targets.some((t) => t.id === a.person));
    body = report({ content: c, stats: counted?.length ? statistics(counted, deptsOf(c)) : null, ...place, staff: staff.length, ...art });
  }
  const link = (p: string, more = '') => `/print/work/musculoskeletal?id=${survey.id}&part=${p}${more}`;
  return (
    <PrintFrame key={`${part}-${extra}`} html={mskPage(`${c.year}년 근골격계 ${PARTS[part]}`, body)} title={PARTS[part]} landscape={part === 'report'}>
      <span className="flex flex-wrap gap-1.5">{(Object.keys(PARTS) as (keyof typeof PARTS)[]).map((p) => <Link key={p} replace href={link(p)} aria-current={p === part ? 'page' : undefined} className={`inline-flex min-h-9 items-center rounded-full border px-3 text-sm ${p === part ? 'border-orange-600 bg-orange-50 font-medium text-orange-800' : 'border-stone-300 text-stone-600'}`}>{PARTS[p]}</Link>)}</span>
      {part === 'symptom' && <Link replace href={link('symptom', `&blank=${extra ? 0 : 2}`)} className={secondaryButton}>{extra ? '빈 장 빼기' : '이름 없는 빈 장 2부 더하기'}</Link>}
      {part === 'report' && <span className="basis-full text-center text-sm text-stone-600">가로 쪽이 섞여 있습니다. 인쇄 창에서 용지는 A4, 배율은 기본값, 여백은 기본값으로 두세요.{locked && ' 건강정보를 볼 수 있게 지정받지 않아 증상조사 통계는 비어 있습니다.'}</span>}
    </PrintFrame>
  );
}
export default function PrintMskPage(props: { searchParams: Params }) { return <Suspense fallback={<p className="p-8 text-sm">불러오는 중…</p>}><Sheets {...props} /></Suspense>; }
