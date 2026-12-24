import type { Metadata } from 'next';
import Link from 'next/link';
import { A4Preview } from '@/components/a4-preview';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Badge, listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { requireUser, type CurrentUser } from '@/lib/auth';
import { getDocument, renderDocument, STATUS_LABEL, type DocStatus, type DocumentRow } from '@/lib/documents';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { keySession } from '@/lib/training';
import { createPdf, deleteDraft, issueDocument, reviseDocument, voidDocument } from './actions';

export const metadata: Metadata = { title: '문서보관함 | 디엠 ERP' };
const PATH = '/documents';
const LIMIT = 200;
type Params = Promise<{ id?: string; q?: string; template?: string; status?: string }>;

/** 'YYYY-MM'의 마지막 날. */
function lastDayOfMonth(month: string) {
  const [year, m] = month.split('-').map(Number);
  return new Date(Date.UTC(year, m, 0)).toISOString().slice(0, 10);
}

async function Detail({ doc, user }: { doc: DocumentRow; user: CurrentUser }) {
  const supabase = await createClient();
  const { html, missing } = await renderDocument(supabase, doc);
  const [{ data: site }, { data: related }] = await Promise.all([
    supabase.from('sites').select('name').eq('id', doc.site_id).maybeSingle(),
    supabase.from('documents').select('id, doc_no, status').is('deleted_at', null)
      .or(`revision_of_id.eq.${doc.id}${doc.revision_of_id ? `,id.eq.${doc.revision_of_id}` : ''}`),
  ]);
  const isAdmin = user.role === 'admin';
  const session = keySession(doc.source_key ?? '');
  const info = [
    ['양식', doc.version.template.name], ['발행일', doc.issued_on], ['사업장', String(doc.snapshot?.site.name ?? site?.name ?? '')],
    ...(doc.void_reason ? [['폐기 사유', doc.void_reason]] : []),
  ];

  return (
    <div key={doc.id} className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div><h2 className="text-lg font-bold">{doc.doc_no ?? '발행 전'}</h2><p className="text-sm text-stone-600">{doc.title}</p></div>
        <Badge>{STATUS_LABEL[doc.status]}</Badge>
      </div>
      <dl className="grid grid-cols-[5rem_1fr] gap-y-1.5 text-sm">
        {info.map(([k, v]) => <div key={k} className="contents"><dt className="text-stone-500">{k}</dt><dd>{v}</dd></div>)}
        {related && related.length > 0 && (
          <div className="contents"><dt className="text-stone-500">개정 관계</dt>
            <dd>{related.map((r) => <Link key={r.id} href={`${PATH}?id=${r.id}`} className="mr-3 text-orange-700 underline">{r.doc_no ?? '작성 중인 개정본'} ({STATUS_LABEL[r.status as DocStatus]})</Link>)}</dd></div>
        )}
      </dl>

      {doc.status === 'draft' ? (
        <div className="space-y-3">
          {missing.length > 0 && <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-900">발행하려면 {missing.map((m) => (m.source === 'company' ? `법인정보의 ${m.label}` : m.label)).join(', ')} 입력이 필요합니다.</p>}
          <div className="flex flex-wrap gap-2">
            <Link href={`${PATH}/${doc.id}/edit`} className={secondaryButton}>수정</Link>
            {isAdmin && missing.length === 0 && <ConfirmButton tone="primary" action={issueDocument} id={doc.id} label="발행" question="발행하면 번호가 붙고 내용을 고칠 수 없습니다. 발행할까요?" />}
            <ConfirmButton action={deleteDraft} id={doc.id} label="삭제" question="작성 중인 문서를 삭제할까요?" />
          </div>
          {!isAdmin && <p className="text-sm text-stone-500">발행은 관리자가 합니다.</p>}
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {doc.pdf_file_id && doc.status === 'issued' && <a href={`${PATH}/${doc.id}/pdf`} target="_blank" className={primaryButton}>PDF 열기 · 인쇄</a>}
          {doc.pdf_file_id && doc.status !== 'issued' && (
            <div className="space-y-2">
              <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800">더 이상 쓰지 않는 문서입니다. 보관된 PDF는 발행 당시 그대로라 &lsquo;{STATUS_LABEL[doc.status]}&rsquo; 표시가 없으니 외부에 제출하지 마세요.</p>
              <a href={`${PATH}/${doc.id}/pdf`} target="_blank" className={secondaryButton}>보관된 PDF 보기</a>
            </div>
          )}
          {doc.pdf_file_id && doc.status === 'issued' && <a href={`${PATH}/${doc.id}/pdf?download`} className={secondaryButton}>PDF 내려받기</a>}
          {!doc.pdf_file_id && isAdmin && <ConfirmButton tone="primary" action={createPdf} id={doc.id} label="PDF 만들기" />}
          {isAdmin && doc.status === 'issued' && <ConfirmButton tone="secondary" action={reviseDocument} id={doc.id} label="개정본 만들기" />}
        </div>
      )}

      {isAdmin && doc.source_key && (
        <p className="text-sm text-stone-700">
          {doc.status === 'draft' ? '발행하면 인쇄할 수 있습니다. ' : session ? '인쇄해서 참석자 서명을 받은 뒤, 교육 기록을 실시함으로 바꾸세요. ' : '인쇄해서 서명을 받은 뒤, 받은 날을 할 일에 기록하세요. '}
          {session ? <Link href={`/training/sessions?id=${session}`} className="font-medium text-orange-700 underline">교육 기록으로 돌아가기</Link>
            : <Link href={`/tasks?id=${encodeURIComponent(doc.source_key)}`} className="font-medium text-orange-700 underline">할 일로 돌아가기</Link>}
        </p>
      )}

      <A4Preview html={html} title={`${doc.title} 미리보기`} />

      {isAdmin && doc.status === 'issued' && (
        <details className="text-sm">
          <summary className="min-h-10 cursor-pointer py-2 text-stone-600">문서 폐기</summary>
          <SaveForm action={voidDocument} submitLabel="폐기">
            <input type="hidden" name="id" value={doc.id} />
            <label className="block space-y-1.5 font-medium"><span>폐기 사유</span><input name="reason" required maxLength={500} className={input} /></label>
            <p className="text-stone-500">번호와 내용은 기록으로 남고, 되돌릴 수 없습니다.</p>
          </SaveForm>
        </details>
      )}
    </div>
  );
}

async function Documents({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  const { id, q = '', template = '', status = '' } = await searchParams;
  const supabase = await createClient();
  const month = todayInSeoul().slice(0, 7);

  let query = supabase.from('documents')
    .select('id, title, doc_no, status, issued_on, version:template_versions!inner(template:document_templates!inner(key))')
    .is('deleted_at', null).order('created_at', { ascending: false }).limit(LIMIT);
  if (template) query = query.eq('version.template.key', template);
  if (status in STATUS_LABEL) query = query.eq('status', status);
  // or() 문법에 쓰이는 기호와 와일드카드를 뺀다.
  const term = q.replace(/[%_*,()"\\:]/g, ' ').trim();
  if (term) query = query.or(`title.ilike.%${term}%,doc_no.ilike.%${term}%`);

  const count = () => supabase.from('documents').select('id', { count: 'exact', head: true }).is('deleted_at', null);
  const [list, templates, issued, thisMonth, drafts, doc] = await Promise.all([
    query,
    supabase.from('document_templates').select('key, name').is('deleted_at', null).order('sort'),
    count().neq('status', 'draft'),
    count().neq('status', 'draft').gte('issued_on', `${month}-01`).lte('issued_on', lastDayOfMonth(month)),
    count().eq('status', 'draft'),
    id ? getDocument(supabase, id) : null,
  ]);
  if (list.error) throw new Error('문서 목록을 읽지 못했습니다.');
  const keep = new URLSearchParams(Object.entries({ q, template, status }).filter(([, v]) => v));
  const href = (docId?: string) => { const p = new URLSearchParams(keep); if (docId) p.set('id', docId); return p.size ? `${PATH}?${p}` : PATH; };

  return (
    <SplitView
      title="문서보관함"
      actions={<Link href={template ? `${PATH}/new?template=${template}` : `${PATH}/new`} className={primaryButton}>문서 작성</Link>}
      backHref={href()}
      detail={doc ? <Detail doc={doc} user={user} /> : id ? <p className="text-sm text-stone-600">문서를 찾을 수 없습니다.</p> : undefined}
      list={
        <>
          <dl className="grid grid-cols-3 gap-3">
            {[['이번 달 발행', thisMonth.count], ['누적 발행', issued.count], ['작성 중', drafts.count]].map(([label, value]) => (
              <div key={label} className="rounded-2xl border border-stone-200 bg-white p-4"><dt className="text-sm text-stone-600">{label}</dt><dd className="mt-1 text-2xl font-bold">{value ?? 0}</dd></div>
            ))}
          </dl>
          <form className="grid gap-2 sm:grid-cols-[1fr_auto_auto_auto]" key={keep.toString()}>
            <input name="q" defaultValue={q} aria-label="검색" placeholder="제목이나 번호 검색" className={input} />
            <select name="template" defaultValue={template} aria-label="양식" className={input}>
              <option value="">모든 양식</option>{templates.data?.map((t) => <option key={t.key} value={t.key}>{t.name}</option>)}
            </select>
            <select name="status" defaultValue={status} aria-label="상태" className={input}>
              <option value="">모든 상태</option>{Object.entries(STATUS_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
            <button className={secondaryButton}>찾기</button>
          </form>
          {list.data.length === 0
            ? <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">{keep.size ? '조건에 맞는 문서가 없습니다.' : '아직 만든 문서가 없습니다.'}</p>
            : (
              <ul className={listBox}>
                {list.data.map((d) => <ListLink key={d.id} href={href(d.id)} selected={d.id === doc?.id} title={d.title} sub={`${d.doc_no ?? '발행 전'} · ${d.issued_on}`} badge={STATUS_LABEL[d.status as DocStatus]} />)}
              </ul>
            )}
          {list.data.length === LIMIT && <p className="text-sm text-stone-500">최근 {LIMIT}건만 보입니다. 검색으로 좁혀 주세요.</p>}
        </>
      }
    />
  );
}

export default function DocumentsPage(props: { searchParams: Params }) {
  return <Loading><Documents {...props} /></Loading>;
}
