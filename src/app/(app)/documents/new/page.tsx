import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { listBox, Loading } from '@/components/ui/split-view';
import { requireUser } from '@/lib/auth';
import type { DocInput } from '@/lib/doc-engine/types';
import { getEmployeeOptions, getLogos, getSources, getTemplate, type Template } from '@/lib/documents';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { DocumentEditor } from '../editor';

export const metadata: Metadata = { title: '문서 작성 | 디엠 ERP' };
type Params = Promise<{ template?: string }>;

async function NewDocument({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  const { template: key } = await searchParams;
  const supabase = await createClient();

  if (!key) {
    const { data, error } = await supabase.from('document_templates').select('id, key, name, category, admin_only').eq('is_active', true).is('deleted_at', null).order('sort');
    if (error) throw new Error('양식 목록을 읽지 못했습니다.');
    const templates: Template[] = data;
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <h1 className="text-2xl font-bold">어떤 문서를 만들까요?</h1>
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
      </div>
    );
  }

  const version = await getTemplate(supabase, key);
  if (!version) notFound();
  const sources = await getSources(supabase);
  const input: DocInput = Object.fromEntries(version.fields_schema.map((f) => [
    f.key, f.type === 'rows' ? [Object.fromEntries((f.columns ?? []).map((c) => [c.key, c.default ?? null]))] : f.default ?? null,
  ]));
  return (
    <>
      <h1 className="mb-6 text-2xl font-bold">{version.template.name} 작성</h1>
      <DocumentEditor key={key} templateKey={key} version={version} sources={sources} logos={await getLogos(supabase, sources)}
        employees={await getEmployeeOptions(supabase, version, user.role === 'admin')}
        initial={{ issued_on: todayInSeoul(), site_id: (sources.sites.find((s) => s.status === '운영') ?? sources.sites[0])?.id ?? '', input }} />
    </>
  );
}

export default function NewDocumentPage(props: { searchParams: Params }) {
  return <Loading><NewDocument {...props} /></Loading>;
}
