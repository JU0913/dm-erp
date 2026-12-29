import { Suspense, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { CalendarSync } from '@/components/calendar-sync';
import { requireUser } from '@/lib/auth';
import { todayInSeoul } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';

async function Shell({ children }: { children: ReactNode }) {
  const { name, email, role } = await requireUser();
  const supabase = await createClient();
  const { data: site } = await supabase.from('sites').select('name').eq('status', '운영').is('deleted_at', null).order('sort').limit(1).maybeSingle();
  return <AppShell user={{ name, email, role }} siteName={site?.name ?? ''} today={todayInSeoul()}>{role === 'admin' && <CalendarSync />}{children}</AppShell>;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-stone-500">불러오는 중…</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
