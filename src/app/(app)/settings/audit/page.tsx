import type { Metadata } from 'next';
import { Suspense } from 'react';
import { NoAccess } from '@/components/no-access';
import { ACTION_LABEL, describeChange, TABLE_LABEL, targetName } from '@/lib/audit';
import { requireUser } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';

export const metadata: Metadata = { title: '변경 기록 | 디엠 ERP' };

const LIMIT = 100;
const time = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul' });

async function Audit() {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;

  const supabase = await createClient();
  const [{ data, error }, people] = await Promise.all([
    supabase.from('audit_logs').select('id, at, actor_email, table_name, row_id, action, before, after').order('id', { ascending: false }).limit(LIMIT),
    supabase.from('employees').select('id, name'),
  ]);
  if (error) throw new Error('변경 기록을 읽지 못했습니다.');

  const names = new Map(people.data?.map((e) => [e.id, e.name]));

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">변경 기록</h1>
        <p className="mt-1 text-sm text-stone-500">최근 {LIMIT}건까지 보입니다. 기록은 고치거나 지울 수 없습니다.</p>
      </div>
      <ul className="divide-y divide-stone-100 rounded-2xl border border-stone-200 bg-white px-5">
        {data.length === 0 && <li className="py-4 text-sm text-stone-500">아직 기록이 없습니다.</li>}
        {data.map((log) => {
          const row = log.after ?? log.before;
          const target = targetName(log.table_name, row) || names.get(row?.employee_id ?? log.row_id);
          return (
            <li key={log.id} className="grid gap-1 py-4 text-sm md:grid-cols-[12rem_1fr] md:gap-4">
              <p className="text-stone-500">{time.format(new Date(log.at))}</p>
              <div>
                <p className="font-medium">
                  {TABLE_LABEL[log.table_name] ?? log.table_name} {ACTION_LABEL[log.action]}
                  {target && ` · ${target}`}
                </p>
                <p className="text-stone-500">{log.actor_email ?? '시스템'}</p>
                <ul className="mt-1 text-stone-700">
                  {describeChange(log.before, log.after).map((line) => <li key={line}>{line}</li>)}
                </ul>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function AuditPage() {
  return <Suspense fallback={<p className="text-sm text-stone-500">불러오는 중…</p>}><Audit /></Suspense>;
}
