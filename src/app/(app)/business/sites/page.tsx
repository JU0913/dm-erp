import type { Metadata } from 'next';
import Link from 'next/link';
import { Details, Fields } from '@/components/ui/fields';
import { SaveForm } from '@/components/ui/save-form';
import { Badge, listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { SITE_FIELDS, type Site } from '@/lib/company';
import { createClient } from '@/lib/supabase/server';
import { saveSite } from './actions';

export const metadata: Metadata = { title: '사업장 | 디엠 ERP' };
const PATH = '/business/sites';
type Params = Promise<{ id?: string; new?: string; edit?: string }>;

async function Sites({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  const params = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.from('sites').select('*').is('deleted_at', null).order('sort').order('created_at');
  if (error) throw new Error('사업장을 읽지 못했습니다.');
  const rows: Site[] = data;
  const canEdit = user.role === 'admin';
  const creating = canEdit && params.new !== undefined;
  const selected = creating ? undefined : rows.find((r) => r.id === params.id);
  const editing = canEdit && selected && params.edit !== undefined;

  const detail = creating || editing ? (
    <div key={selected?.id ?? 'new'}>
      <h2 className="mb-4 text-lg font-bold">{editing ? `${selected.name} 수정` : '사업장 추가'}</h2>
      <SaveForm action={saveSite} submitLabel="저장">
        {editing && <input type="hidden" name="id" value={selected.id} />}
        <Fields fields={SITE_FIELDS} values={selected} />
      </SaveForm>
    </div>
  ) : selected && (
    <>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-bold">{selected.name}</h2>
        <Badge>{selected.status}</Badge>
      </div>
      <Details fields={SITE_FIELDS.filter((f) => f.key !== 'name' && f.key !== 'status')} values={selected} />
      {canEdit && <Link href={`${PATH}?id=${selected.id}&edit`} className={`mt-5 ${secondaryButton}`}>수정</Link>}
    </>
  );

  return (
    <SplitView
      title="사업장"
      description="문서를 쓸 때 고른 사업장의 주소와 전화가 들어갑니다."
      actions={canEdit && <Link href={`${PATH}?new`} className={primaryButton}>사업장 추가</Link>}
      backHref={PATH}
      detail={detail}
      list={
        <ul className={listBox}>
          {rows.map((r) => (
            <ListLink key={r.id} href={`${PATH}?id=${r.id}`} selected={r.id === selected?.id} title={r.name} sub={`${r.address} ${r.address_detail}`.trim()} badge={r.status} />
          ))}
        </ul>
      }
    />
  );
}

export default function SitesPage(props: { searchParams: Params }) {
  return <Loading><Sites {...props} /></Loading>;
}
