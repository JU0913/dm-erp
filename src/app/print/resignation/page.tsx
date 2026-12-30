import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { PrintBar } from '../print-button';
import { Resignation, type Letter } from './sheet';

export const metadata: Metadata = { title: '사직서 | 디엠 ERP' };
const CSS = '@page { size: A4 portrait; margin: 0; } @media print { .paper { box-shadow: none !important; margin: 0 !important; min-height: 0 !important; height: 296mm; overflow: hidden; -webkit-print-color-adjust: exact; print-color-adjust: exact; } }';
const BLANK: Letter = { department: '', position: '', name: '', birth: '', hired: '', left: '', reason: '', on: '' };

async function Page({ searchParams }: { searchParams: Promise<{ id?: string }> }) {
  if ((await requireUser()).role !== 'admin') return <div className="p-8"><NoAccess /></div>;
  const { id } = await searchParams;
  const supabase = await createClient();
  const today = todayInSeoul();
  const { data, error } = await supabase.from('employees').select('id, name, department, position, hired_on, left_on').is('deleted_at', null).order('name');
  if (error) throw new Error('직원을 읽지 못했습니다.');
  const person = data.find((e) => e.id === id);
  const secret = person && (await supabase.from('employee_private').select('birth').eq('id', person.id).maybeSingle()).data;
  // 이미 그만둔 사람도 다시 인쇄할 수 있게, 고른 사람은 목록에 남긴다.
  const people = data.filter((e) => !e.left_on || e.left_on >= today || e.id === id).map((e) => ({ id: e.id, label: [e.name, e.department, e.position].filter(Boolean).join(' · ') }));
  const initial = person ? { ...BLANK, department: person.department, position: person.position, name: person.name, birth: secret?.birth ?? '', hired: person.hired_on, left: person.left_on ?? '', on: person.left_on && person.left_on < today ? '' : today } : BLANK;
  return <><style>{CSS}</style><PrintBar /><Resignation key={person?.id ?? 'blank'} people={people} selected={person?.id ?? ''} initial={initial} /></>;
}
export default function ResignationPage(props: { searchParams: Promise<{ id?: string }> }) { return <Suspense><Page {...props} /></Suspense>; }
