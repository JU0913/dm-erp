import Link from 'next/link';
import type { ReactNode } from 'react';
import { DriveLinks } from '@/components/drive-links';
import { Rules } from '@/components/ui/rules';
import { PAGE_RULES } from '@/config/rules';

const TABS = [['', '월별 기록'], ['/balance', '남은 연차'], ['/settings', '공휴일·기준']] as const;

export function LeaveHeader({ active, year, isAdmin, children }: { active: (typeof TABS)[number][0]; year: number; isAdmin: boolean; children?: ReactNode }) {
  return (
    <div className="mb-6 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">근태·연차·휴가</h1>
        <div className="flex flex-wrap items-center gap-2">{isAdmin && <DriveLinks spot="leave" manage={false} />}{children}</div>
      </div>
      <nav aria-label="연차 메뉴" className="flex gap-1 border-b border-stone-200">
        {TABS.filter(([path]) => isAdmin || path !== '/settings').map(([path, label]) => (
          <Link key={path} href={`/hr/leave${path}?y=${year}`} aria-current={path === active ? 'page' : undefined}
            className={`-mb-px inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium ${path === active ? 'border-orange-600 text-orange-700' : 'border-transparent text-stone-600 hover:text-stone-900'}`}>
            {label}
          </Link>
        ))}
      </nav>
      {isAdmin && <Rules rules={PAGE_RULES.leave} />}
    </div>
  );
}

const arrow = 'inline-flex size-11 items-center justify-center rounded-xl border border-stone-300 bg-white hover:bg-stone-50';

/** 앞뒤로 넘기는 단추. 첫 해보다 앞이면 누를 수 없다. */
export function Stepper({ label, prev, next }: { label: string; prev?: { href: string; label: string }; next?: { href: string; label: string } }) {
  return (
    <div className="flex items-center gap-2">
      {prev ? <Link href={prev.href} aria-label={prev.label} className={arrow}>‹</Link> : <span aria-hidden className={`${arrow} text-stone-300`}>‹</span>}
      <p className="min-w-28 text-center text-lg font-semibold">{label}</p>
      {next ? <Link href={next.href} aria-label={next.label} className={arrow}>›</Link> : <span aria-hidden className={`${arrow} text-stone-300`}>›</span>}
    </div>
  );
}
