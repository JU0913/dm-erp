import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { FileRow } from '@/components/training/session-files';
import { UploadFiles } from '@/components/training/upload-files';
import { listBox, Loading, SlimLink, SplitView } from '@/components/ui/split-view';
import { docsOf, missingProofs } from '@/config/training-docs';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { heldText } from '@/lib/training';
import { readTraining, readTrainingFiles } from '@/lib/training-data';

export const metadata: Metadata = { title: '교육자료·증빙 | 디엠 ERP' };
const PATH = '/training/files';
type Params = Promise<{ id?: string }>;

async function Files({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { id } = await searchParams;
  const supabase = await createClient();
  const [{ courses, sessions }, files] = await Promise.all([readTraining(supabase), readTrainingFiles(supabase)]);
  const listed = courses.filter((c) => c.is_active || files.some((f) => f.course_id === c.id));
  const chosen = listed.find((c) => c.code === id);
  const course = chosen ?? listed[0];
  const mine = files.filter((f) => f.course_id === course?.id);
  const materials = mine.filter((f) => f.kind === '교육자료');
  const held = sessions.filter((s) => s.course_id === course?.id && s.status === 'done');
  return (
    <SplitView title="교육자료·증빙" description="강의 자료는 교육 종류별로, 사진과 서명본은 교육한 날짜별로 모입니다. 파일은 열 때만 받아 오므로 많이 올려도 화면이 느려지지 않습니다." backHref={PATH} wide preset={!chosen}
      list={<div className="!grow-0"><ul className={listBox}>{listed.map((c) => { const n = files.filter((f) => f.course_id === c.id).length; return <SlimLink key={c.id} href={`${PATH}?id=${c.code}`} selected={c.id === course?.id} title={c.name} badge={n ? `${n}개` : undefined} />; })}</ul></div>}
      detail={course && (
        <div key={course.id} className="space-y-5">
          <h2 className="text-lg font-bold">{course.name}</h2>
          <section>
            <h3 className="mb-1 font-semibold">교육자료 {materials.length}개</h3>
            {materials.length > 0 && <ul className="mb-2 divide-y divide-stone-100">{materials.map((f) => <FileRow key={f.id} file={f} />)}</ul>}
            <UploadFiles kind="교육자료" id={course.id} label="교육자료 올리기" primary />
            <p className="mt-1.5 text-sm text-stone-500">여러 개를 한꺼번에 고를 수 있습니다. PDF, 사진, 파워포인트, 워드, 엑셀, 한글, MP4, ZIP을 한 개에 50MB까지 올립니다.</p>
          </section>
          <section>
            <h3 className="mb-1 font-semibold">교육한 날짜별 사진·증빙</h3>
            {held.length === 0 && <p className="text-sm text-stone-500">아직 실시한 교육이 없습니다.</p>}
            <ul className="divide-y divide-stone-100">
              {held.map((s) => { const own = mine.filter((f) => f.session_id === s.id); const missing = missingProofs(course.code, own); return (
                <li key={s.id} className="py-2.5"><p className="flex flex-wrap items-center justify-between gap-2 text-sm"><Link href={`/training/sessions?id=${s.id}`} className="font-medium text-orange-700 hover:underline">{heldText(s)}</Link>{missing.length > 0 && <span className="text-xs text-orange-700">{missing.join(', ')} 아직 없음</span>}</p>
                  {own.length > 0 && <ul>{own.map((f) => <FileRow key={f.id} file={f} tag={f.kind} />)}</ul>}</li>); })}
            </ul>
          </section>
          <p className="text-sm text-stone-500">이 교육에 필요한 증빙: {docsOf(course.code).proofs.join(', ')}</p>
        </div>
      )} />
  );
}
export default function TrainingFilesPage(props: { searchParams: Params }) { return <Loading><Files {...props} /></Loading>; }
