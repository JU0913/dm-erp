import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { listBox, Loading } from '@/components/ui/split-view';
import { requireUser } from '@/lib/auth';
import type { DocInput } from '@/lib/doc-engine/types';
import { getEmployeeOptions, getLogos, getSources, getTemplate, type Template } from '@/lib/documents';
import { todayInSeoul } from '@/lib/effective';
import { parseLeaveForm } from '@/lib/leave-forms';
import { noticeTemplate, parseNoticeKey } from '@/lib/notices';
import { createClient } from '@/lib/supabase/server';
import { readLeaveForm } from '@/lib/leave-data';
import { readNoticeInput } from '@/lib/task-data';
import { sessionKey } from '@/lib/training';
import { readTrainingLog, readTrainingPlan } from '@/lib/training-data';
import { DocumentEditor } from '../editor';
import { TrainingChoice } from './training-choice';

export const metadata: Metadata = { title: '문서 작성 | 디엠 ERP' };
type Params = Promise<{ template?: string; task?: string; leave?: string; training?: string; plan?: string; blank?: string }>;

async function NewDocument({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  const { template, task, leave, training, plan, blank } = await searchParams;
  const supabase = await createClient();
  const notice = user.role === 'admin' && task ? parseNoticeKey(task) : undefined;
  const form = user.role === 'admin' && leave ? parseLeaveForm(leave) : undefined;
  const log = user.role === 'admin' && training && /^[0-9a-f-]{36}$/.test(training) ? await readTrainingLog(supabase, training) : undefined;
  if (training && !log) notFound();
  const planYear = user.role === 'admin' && plan && /^20[2-9]\d$/.test(plan) && plan >= '2027' ? Number(plan)
    : user.role === 'admin' && template === 'training_plan' ? Math.max(2027, Number(todayInSeoul().slice(0, 4))) : undefined;
  if (user.role === 'admin' && template === 'training_log' && blank === undefined) return <TrainingChoice />;
  const key = log ? 'training_log' : planYear ? 'training_plan' : notice ? noticeTemplate(notice) : form ? form.template : template;

  if (!key) {
    const { data, error } = await supabase.from('document_templates').select('id, key, name, category, admin_only').eq('is_active', true).is('deleted_at', null).order('sort');
    if (error) throw new Error('양식 목록을 읽지 못했습니다.');
    const templates: Template[] = data;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-xl font-bold">어떤 문서를 만들까요?</h1>
        {[...new Set(templates.map((t) => t.category))].map((category) => (
          <section key={category}>
            <h2 className="mb-3 font-semibold">{category}</h2>
            <ul className={listBox}>
              {templates.filter((t) => t.category === category).map((t) => (
                <li key={t.key}>
                  <Link href={`/documents/new?template=${t.key}`} className="flex min-h-14 items-center justify-between px-5 text-sm font-medium hover:bg-stone-50">
                    {t.name}{t.admin_only && <span className="font-normal text-stone-500">관리자 전용</span>}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {user.role === 'admin' && (
          <section>
            <h2 className="mb-3 font-semibold">인사 서류</h2>
            <ul className={listBox}><li><a href="/print/resignation" target="_blank" className="flex min-h-14 items-center justify-between px-5 text-sm font-medium hover:bg-stone-50">사직서<span className="font-normal text-stone-500">저장하지 않고 바로 인쇄</span></a></li></ul>
          </section>
        )}
      </div>
    );
  }

  const version = await getTemplate(supabase, key);
  if (!version) notFound();
  const sources = await getSources(supabase);
  const today = todayInSeoul();
  const filled = notice && task ? await readNoticeInput(supabase, task, today) : undefined;
  if (notice && !filled) notFound();
  const prepared = form && await readLeaveForm(supabase, form, today);
  const yearly = planYear ? await readTrainingPlan(supabase, planYear, today) : undefined;
  const input: DocInput = Object.fromEntries(version.fields_schema.map((f) => [
    f.key, f.type === 'rows' ? [Object.fromEntries((f.columns ?? []).map((c) => [c.key, c.default ?? null]))] : f.default ?? null,
  ]));
  return (
    <>
      <h1 className="mb-4 text-xl font-bold">{version.template.name} 작성</h1>
      {filled && (
        <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          직원과 연차 기록으로 미리 채웠습니다. 일수는 매달 개근한 것으로 계산하니 실제와 맞는지 확인하세요.
          {(filled.remaining === null || filled.unset === null) && ' 비어 있는 일수는 계산할 기록이 없으니 직접 적으세요. 2026년에 쓴 연차는 엑셀 대장에서 확인합니다.'}
        </p>
      )}
      {prepared && (
        <ul className="mb-6 space-y-1 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {['월별 기록의 내용으로 미리 채웠습니다. 저장하기 전에 확인하세요.', ...prepared.warnings].map((text) => <li key={text}>{text}</li>)}
        </ul>
      )}
      {log && <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">교육 기록으로 미리 채웠습니다. 여기서 고친 내용은 교육 기록에 반영되지 않으니, 틀린 곳은 교육 기록에서 고치세요.</p>}
      {yearly && <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">연간 일정표로 미리 채웠습니다. 교육할 날을 정했으면 예정일을 고치세요. 결재 칸은 비워 두었습니다.</p>}
      {key === 'env_appointment' && (
        <p className="mb-6 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          회사에 보관하는 임명장입니다. 관할 구청에 내는 임명 신고는 따로 해야 합니다. 임명장을 만든 뒤에는{' '}
          <Link href="/training/settings" className="font-medium underline">교육 대상·기준</Link>에 같은 임명일을 적어야 교육 기한이 잡힙니다.
        </p>
      )}
      <DocumentEditor key={task ?? leave ?? training ?? plan ?? key} sourceKey={log ? sessionKey(training!) : filled ? task : form?.month ? `confirm:${leave}` : undefined} templateKey={key} version={version} sources={sources} logos={await getLogos(supabase, sources)}
        employees={await getEmployeeOptions(supabase, version, user.role === 'admin')}
        initial={{ issued_on: today, site_id: (sources.sites.find((s) => s.status === '운영') ?? sources.sites[0])?.id ?? '', input: { ...input, ...filled, ...prepared?.input, ...log, ...yearly } }} />
    </>
  );
}

export default function NewDocumentPage(props: { searchParams: Params }) {
  return <Loading><NewDocument {...props} /></Loading>;
}
