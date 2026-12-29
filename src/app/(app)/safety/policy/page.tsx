import type { Metadata } from 'next';
import { NoAccess } from '@/components/no-access';
import { Loading } from '@/components/ui/split-view';
import { POLICY_SIGNED, POLICY_SIGNED_ON } from '@/config/safety';
import { aiReady } from '@/lib/ai';
import { requireUser } from '@/lib/auth';
import { corpName } from '@/lib/doc-engine/render';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { readOfficeDocs } from '@/lib/office-docs';
import { readPolicy } from '@/lib/safety';
import { createClient } from '@/lib/supabase/server';
import { PolicyEditor } from './editor';

export const metadata: Metadata = { title: '안전보건 경영방침 | 디엠 ERP' };

async function Policy() {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const supabase = await createClient();
  const today = todayInSeoul();
  const [docs, companies] = await Promise.all([readOfficeDocs(supabase, 'policy'), supabase.from('company_profiles').select('legal_name, ceo_name, effective_from').is('deleted_at', null)]);
  const company = pickEffective(companies.data ?? [], today);
  const versions = docs.flatMap((d) => { const policy = readPolicy(d.body); return policy ? [{ id: d.id, on: d.effective_on, policy }] : []; });
  return <PolicyEditor key={versions[0]?.id ?? 'draft'} versions={versions} signed={{ on: POLICY_SIGNED_ON, policy: POLICY_SIGNED }} company={corpName(company?.legal_name ?? '')} ceo={company?.ceo_name ?? ''} today={today} ai={aiReady()} />;
}
export default function PolicyPage() { return <Loading><Policy /></Loading>; }
