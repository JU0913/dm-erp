import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PageHead } from '@/components/ui/board';
import { Loading } from '@/components/ui/split-view';
import { secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { OUTSIDE, readContacts } from '@/lib/postings';
import { createClient } from '@/lib/supabase/server';
import { ContactsEditor } from './editor';

export const metadata: Metadata = { title: '비상연락망 | 디엠 ERP' };

async function ContactsPage() {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const supabase = await createClient();
  const [doc, staff, phones] = await Promise.all([
    supabase.from('posting_docs').select('body').eq('key', 'contacts').is('deleted_at', null).maybeSingle(),
    supabase.from('employees').select('id, name, department, position').is('deleted_at', null).or(`left_on.is.null,left_on.gte.${todayInSeoul()}`).order('hired_on').order('name'),
    supabase.from('employee_private').select('id, phone'),
  ]);
  if (doc.error || staff.error || phones.error) throw new Error('비상연락망을 읽지 못했습니다.');
  const phone = new Map(phones.data.map((p) => [p.id, p.phone]));
  const people = staff.data.map((s) => ({ id: s.id, name: s.name, role: [s.department, s.position].filter(Boolean).join(' '), phone: phone.get(s.id) ?? '' }));
  const saved = doc.data && readContacts(doc.data.body);
  return (
    <div className="space-y-4">
      <PageHead title="비상연락망" sub="고치고 저장하면 다음에 그대로 이어서 쓸 수 있습니다." actions={<Link href="/postings?item=contacts" className={secondaryButton}>게시 현황으로</Link>} />
      <ContactsEditor staff={people} initial={saved || { people: people.map((p) => ({ ...p, phone: '' })), outside: OUTSIDE, note: '' }} />
    </div>
  );
}
export default function Page() { return <Loading><ContactsPage /></Loading>; }
