'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import { bottomMenu, menuGroups, topMenu, type MenuItem } from '@/config/menu';

const BOTTOM_TABS = [
  { href: '/', label: '홈' },
  { href: '/soon/tasks', label: '할 일' },
  { href: '/soon/calendar', label: '일정' },
  { href: '/soon/documents', label: '문서함' },
];

function isActive(pathname: string, href: string) {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(href + '/');
}

function ItemLink({
  item,
  pathname,
  collapsed,
  onNavigate,
}: {
  item: MenuItem;
  pathname: string;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const active = isActive(pathname, item.href);
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors ${
        active
          ? 'bg-orange-500 text-white'
          : item.status === 'soon'
            ? 'text-stone-400 hover:bg-stone-100'
            : 'text-stone-800 hover:bg-orange-50'
      }`}
    >
      <span className={collapsed ? 'sr-only' : 'truncate'}>{item.label}</span>
      {item.status === 'soon' && !collapsed && (
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] ${active ? 'bg-white/20 text-white' : 'bg-stone-200 text-stone-500'}`}>
          준비중
        </span>
      )}
    </Link>
  );
}

function Nav({
  pathname,
  collapsed,
  onNavigate,
}: {
  pathname: string;
  collapsed: boolean;
  onNavigate: () => void;
}) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  return (
    <nav aria-label="주 메뉴" className="flex h-full flex-col gap-1 overflow-y-auto p-3">
      {topMenu.map((item) => (
        <ItemLink key={item.id} item={item} pathname={pathname} collapsed={collapsed} onNavigate={onNavigate} />
      ))}
      <div className="my-2 border-t border-stone-200" />
      {menuGroups.map((group) => {
        const isOpen = open[group.id] ?? group.items.some((i) => isActive(pathname, i.href));
        return (
          <div key={group.id}>
            {collapsed ? (
              <div className="px-3 py-2 text-center text-xs text-stone-400" title={group.label}>
                {group.label.slice(0, 1)}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setOpen((s) => ({ ...s, [group.id]: !isOpen }))}
                aria-expanded={isOpen}
                className="flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-sm font-semibold text-stone-700 hover:bg-stone-100"
              >
                {group.label}
                <span className="text-stone-400">{isOpen ? '−' : '+'}</span>
              </button>
            )}
            {(isOpen || collapsed) && (
              <div className={collapsed ? 'hidden' : 'ml-2 mt-1 flex flex-col gap-0.5 border-l border-stone-200 pl-2'}>
                {group.items.map((item) => (
                  <ItemLink key={item.id} item={item} pathname={pathname} collapsed={collapsed} onNavigate={onNavigate} />
                ))}
              </div>
            )}
          </div>
        );
      })}
      <div className="mt-auto pt-3">
        {bottomMenu.map((item) => (
          <ItemLink key={item.id} item={item} pathname={pathname} collapsed={collapsed} onNavigate={onNavigate} />
        ))}
      </div>
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const closeDrawer = () => setDrawerOpen(false);

  return (
    <div className="flex min-h-screen bg-[#FAFAF9] text-stone-900">
      {/* 데스크톱 사이드바 (≥1024px) */}
      <aside
        className={`hidden shrink-0 border-r border-stone-200 bg-white transition-[width] duration-200 lg:sticky lg:top-0 lg:block lg:h-screen ${
          collapsed ? 'w-16' : 'w-[260px]'
        }`}
      >
        <div className="flex h-14 items-center justify-between border-b border-stone-200 px-3">
          {!collapsed && <span className="font-bold text-orange-600">디엠 ERP</span>}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
            className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100"
          >
            {collapsed ? '»' : '«'}
          </button>
        </div>
        <Nav pathname={pathname} collapsed={collapsed} onNavigate={() => {}} />
      </aside>

      {/* 모바일 서랍형 사이드바 (<1024px) */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="메뉴 닫기" onClick={closeDrawer} className="absolute inset-0 bg-black/30" />
          <aside className="absolute left-0 top-0 h-full w-[80%] max-w-[300px] bg-white shadow-xl">
            <div className="flex h-14 items-center justify-between border-b border-stone-200 px-4">
              <span className="font-bold text-orange-600">디엠 ERP</span>
              <button type="button" onClick={closeDrawer} className="rounded-lg px-2 py-1 text-stone-500 hover:bg-stone-100">
                닫기
              </button>
            </div>
            <Nav pathname={pathname} collapsed={false} onNavigate={closeDrawer} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        {/* 상단 바 */}
        <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-stone-200 bg-white/90 px-4 backdrop-blur">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="메뉴 열기"
            className="rounded-lg px-2 py-1 text-stone-600 hover:bg-stone-100 lg:hidden"
          >
            ☰
          </button>
          <span className="font-bold text-orange-600 lg:hidden">디엠 ERP</span>
          <div className="ml-auto text-sm text-stone-500">서초정비사업소</div>
        </header>

        <main className="flex-1 px-4 pb-24 pt-6 lg:px-8 lg:pb-10">{children}</main>
      </div>

      {/* 모바일 하단 탭 (<1024px) */}
      <nav aria-label="하단 탭" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-stone-200 bg-white lg:hidden">
        {BOTTOM_TABS.map((tab) => {
          const active = isActive(pathname, tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={active ? 'page' : undefined}
              className={`py-3 text-center text-xs ${active ? 'font-semibold text-orange-600' : 'text-stone-500'}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
