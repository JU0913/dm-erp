import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Loading } from '@/components/ui/split-view';
import { requireUser } from '@/lib/auth';
import { getDocument, getEmployeeOptions, getLogos, getSources } from '@/lib/documents';
import { createClient } from '@/lib/supabase/server';
import { DocumentEditor } from '../../editor';

export const metadata: Metadata = { title: '문서 수정 | 디엠 ERP' };
type Params = Promise<{ id: string }>;

async function EditDocument({ params }: { params: Params }) {
  const user = await requireUser();
  const { id } = await params;
  const supabase = await createClient();
  const doc = await getDocument(supabase, id);
  if (!doc) notFound();
  if (doc.status !== 'draft') redirect(`/documents?id=${id}`);
  const [sources, original] = await Promise.all([getSources(supabase), doc.revision_of_id ? getDocument(supabase, doc.revision_of_id) : null]);
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{doc.version.template.name} 수정</h1>
      <DocumentEditor key={id} documentId={id} templateKey={doc.version.template.key} version={doc.version} sources={sources} logos={await getLogos(supabase, sources)}
        employees={await getEmployeeOptions(supabase, doc.version, user.role === 'admin')}
        initial={{ issued_on: doc.issued_on, site_id: doc.site_id, input: doc.input }} revisionOf={original?.doc_no ?? undefined} />
    </>
  );
}

export default function EditDocumentPage(props: { params: Params }) {
  return <Loading><EditDocument {...props} /></Loading>;
}
