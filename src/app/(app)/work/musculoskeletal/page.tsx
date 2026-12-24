import { Printer } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Rules } from '@/components/ui/rules';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Badge, Loading } from '@/components/ui/split-view';
import { card, fitPage, input, secondaryButton } from '@/components/ui/styles';
import { sectionTitle } from '@/components/ui/board';
import { checkDef } from '@/config/checks';
import { aiReady } from '@/lib/ai';
import { requireUser } from '@/lib/auth';
import { addMonths, formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import { MSK_CYCLE } from '@/config/msk';
import { findTargets } from '@/lib/msk';
import { MSK, readFormArt, readMskAnswers, readMskRecords, readStaff, readSurveys } from '@/lib/msk-data';
import { createClient } from '@/lib/supabase/server';
import { EVIDENCES, isClosed, workHref, workState, type WorkRecord } from '@/lib/work';
import { readWorkFiles } from '@/lib/work-data';
import { toggleGrant } from '../../settings/users/actions';
import { addWorkFile, finishWork, reopenWork, saveWork } from '../actions';
import { startSurvey } from './actions';
import { Editor } from './editor';
import { MaskFileInput } from '@/components/ui/mask-file';

export const metadata: Metadata = { title: '근골격계 유해요인조사 | 디엠 ERP' };
type Params = Promise<{ id?: string; step?: string; new?: string; list?: string }>;
const label = 'block space-y-1.5 text-sm font-medium';

async function Finish({ record, today }: { record: WorkRecord; today: string }) {
  const files = await readWorkFiles(await createClient(), record.id);
  return (
    <section className="space-y-4 rounded-xl border border-stone-200 p-4">
      <h3 className={sectionTitle}>서명본 보관과 완료</h3>
      {files.length > 0 && <ul className="space-y-1 text-sm">{files.map((f) => <li key={f.id}><a href={`/api/work-files/${f.id}`} target="_blank" className="text-orange-700 underline">{f.name}</a></li>)}</ul>}
      <details className="text-sm"><summary className="min-h-10 cursor-pointer py-2 font-medium text-orange-700">서명한 보고서 스캔 올리기 (필요할 때만)</summary>
        <SaveForm key={files.length} action={addWorkFile} submitLabel="올리기"><input type="hidden" name="id" value={record.id} /><MaskFileInput label="PDF나 사진 (20MB까지). 직원이 적은 증상조사표는 건강정보라 올리지 말고 종이로 보관하세요." /></SaveForm></details>
      {record.status === '완료' ? (
        <div className="space-y-3 text-sm"><p><strong>{formatDay(record.done_on!)} 완료</strong> · {record.evidence}{record.paper_place && ` (${record.paper_place})`}</p><ConfirmButton action={reopenWork} id={record.id} label="완료 취소" tone="secondary" question="완료를 취소하고 다시 고칠까요? 3년 뒤 조사로 만든 일은 그대로 남습니다." /></div>
      ) : (
        <SaveForm action={finishWork} submitLabel="조사 완료로 저장">
          <input type="hidden" name="id" value={record.id} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className={label}><span>조사를 마친 날</span><input name="done_on" type="date" required max={today} defaultValue={today} className={input} /></label>
            <label className={label}><span>다음 정기조사(3년 뒤)</span><input name="next_due" type="date" required defaultValue={addMonths(today, MSK_CYCLE)} className={input} /></label>
            <label className={label}><span>무엇으로 확인했나요</span><select name="evidence" defaultValue="종이 서류" className={input}>{EVIDENCES.map((e) => <option key={e}>{e}</option>)}</select></label>
            <label className={label}><span>종이 서류 보관 위치</span><input name="place" maxLength={200} defaultValue={record.paper_place} placeholder="예: 안전 서류철 3번" className={input} /></label>
          </div>
          <label className={label}><span>확인한 내용(직접 확인일 때)</span><input name="evidence_note" maxLength={500} className={input} /></label>
        </SaveForm>
      )}
    </section>
  );
}

async function Musculoskeletal({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  if (user.role !== 'admin') return <NoAccess />;
  const query = await searchParams;
  const supabase = await createClient();
  const today = todayInSeoul();
  const [records, surveys, staff, art] = await Promise.all([readMskRecords(supabase), readSurveys(supabase), readStaff(supabase, today), readFormArt(supabase)]);
  const open = records.filter((r) => !isClosed(r)).at(-1);
  const record = records.find((r) => r.id === query.id) ?? open ?? records[0];
  const survey = record && surveys.find((s) => s.record_id === record.id);
  const rules = checkDef('msk').rules;
  const head = (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3 fit:mb-3">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1"><h1 className="text-xl font-bold">근골격계 유해요인조사</h1>{record && <><span className="text-sm text-stone-600">{record.status === '완료' ? `${formatDay(record.done_on!)} 완료` : `기한 ${formatDay(record.due_on!)}`}</span><Badge>{workState(record, today)}</Badge></>}</div>
      <div className="flex flex-wrap items-center gap-2">
        {records.length > 1 && <nav aria-label="조사 고르기" className="flex flex-wrap gap-1.5">{records.map((r) => <Link key={r.id} href={workHref(r)} aria-current={r.id === record?.id ? 'page' : undefined} className={`inline-flex min-h-10 items-center rounded-xl border px-3 text-sm ${r.id === record?.id ? 'border-orange-600 bg-orange-50 font-semibold text-orange-800' : 'border-stone-300 bg-white hover:bg-stone-50'}`}>{(r.done_on ?? r.due_on)?.slice(0, 4)}년</Link>)}</nav>}
        {survey && <a href={`/print/work/musculoskeletal?id=${survey.id}&part=report`} target="_blank" className={secondaryButton}><Printer aria-hidden className="size-4" />보고서 인쇄</a>}
      </div>
    </div>
  );
  if (!record || (query.new !== undefined && !open)) {
    return (
      <div className={fitPage}>{head}<section className={`${card} max-w-xl space-y-4`}><h2 className="font-semibold">새 조사 기한 정하기</h2>
        <SaveForm action={saveWork} submitLabel="저장"><input type="hidden" name="menu" value={MSK} /><input type="hidden" name="title" value="근골격계 유해요인조사" /><input type="hidden" name="status" value="예정" /><input type="hidden" name="risk" value="높음" />
          <label className={label}><span>조사 기한</span><input name="due_on" type="date" required className={input} /></label></SaveForm><Rules rules={rules} open /></section></div>
    );
  }
  if (!survey) {
    const targets = findTargets(staff);
    return (
      <div className={fitPage}>{head}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <section className={`${card} space-y-4 text-sm`}>
            {record.status === '완료' ? <><h2 className="text-base font-semibold">{formatDay(record.done_on!)}에 한 조사</h2><p>ERP를 쓰기 전에 한 조사라 기록만 있습니다. 보고서 스캔이 있으면 아래에 올려 두세요.</p><Finish record={record} today={today} /></> : <>
              <h2 className="text-base font-semibold">{record.due_on!.slice(0, 4)}년 조사 시작하기</h2>
              <p>누르면 조사 대상 {targets.length}명{targets.length > 0 && `(${targets.map((t) => t.name).join(', ')})`}과 판금·도장·공장장의 작업 이름을 미리 채워 둡니다. 다음 화면에서 순서대로 고치고 채우면 보고서가 완성됩니다.</p>
              <ConfirmButton tone="primary" action={startSurvey} id={record.id} label="조사 시작하기" />
              {record.note && <p className="rounded-xl bg-amber-50 px-4 py-3 text-amber-900">{record.note}</p>}</>}
          </section>
          <Rules rules={rules} open />
        </div>
      </div>
    );
  }
  const [answers, births] = await Promise.all([readMskAnswers(supabase, survey.id), supabase.from('employee_private').select('id, birth')]);
  const age = (id: string) => { const birth = births.data?.find((b) => b.id === id)?.birth; return birth ? Number(today.slice(0, 4)) - Number(birth.slice(0, 4)) - Number(today.slice(5) < birth.slice(5)) : 0; };
  const career = (day: string) => Math.max(0, (Number(today.slice(0, 4)) - Number(day.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(day.slice(5, 7)) - Number(today.slice(8) < day.slice(8)));
  const wanted = Number(query.step);
  const grant = (
    <div className="space-y-3 rounded-xl border border-stone-200 p-4 text-sm"><p>증상조사 답은 건강정보라 관리자도 따로 지정해야 볼 수 있습니다. 건강진단과 같은 권한이고, 누가 언제 켰는지 변경 기록에 남습니다.</p><ConfirmButton tone="primary" action={toggleGrant.bind(null, 'health_check')} id={user.id} label="내가 볼 수 있게 하기" /></div>
  );
  return (
    <div className={fitPage}>
      {head}
      <Editor key={`${survey.id}-${answers === null}`} id={survey.id} version={survey.updated_at} initial={survey.content} answers={answers} ai={aiReady()} art={Boolean(art.reba && art.tasks)} first={wanted >= 1 && wanted <= 9 ? wanted - 1 : 0}
        staff={staff.map((s) => ({ id: s.id, name: s.name, dept: findTargets([s])[0]?.dept ?? s.department, age: age(s.id), career: career(s.hired_on) }))} grant={grant}
        finish={<><Finish record={record} today={today} /><Rules rules={rules} /></>} />
    </div>
  );
}
export default function MusculoskeletalPage(props: { searchParams: Params }) { return <Loading><Musculoskeletal {...props} /></Loading>; }
