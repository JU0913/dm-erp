import { Suspense, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { requireUser } from '@/lib/auth';

async function Shell({ children }: { children: ReactNode }) {
  const { name, email, role } = await requireUser();
  return <AppShell user={{ name, email, role }}>{children}</AppShell>;
}

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<p className="p-8 text-sm text-stone-500">불러오는 중…</p>}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
