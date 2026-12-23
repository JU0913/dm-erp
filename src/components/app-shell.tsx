'use client';

import {
  ArrowLeft, BadgeCheck, BriefcaseBusiness, Building2, CalendarDays, Car, ChevronDown, FolderOpen, GraduationCap, HardHat,
  Handshake, House, Leaf, ListTodo, LogOut, Megaphone, Menu, Package, PanelLeftClose, PanelLeftOpen, Scale,
  Settings, UserRound, Users, Wallet, Wrench, X, type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { signOut } from '@/app/login/actions';
import { GlobalSearch } from '@/components/global-search';
import { allMenuItems, menuGroups, settingsGroup, topMenu, visibleItems, type MenuGroup, type MenuItem } from '@/config/menu';
import { ROLE_LABEL, type Role } from '@/lib/roles';

const ICONS: Record<string, LucideIcon> = {
  home: House, tasks: ListTodo, calendar: CalendarDays, documents: FolderOpen,
  management: BriefcaseBusiness, corp: Building2, accounting: Wallet, hr: Users, legal: Scale,
  business: BadgeCheck, 'auto-repair': Car, safety: HardHat, training: GraduationCap, environment: Leaf,
  facility: Wrench, vendor: Handshake, customer: Users, general: Package, pr: Megaphone, settings: Settings,
};

type ShellUser = { name: string; email: string; role: Role };

const isActive = (pathname: string, href: string) =>
  href === '/' ? pathname === '/' : pathname === href
    // /training 아래의 /training/sessions처럼 더 맞는 메뉴가 있으면 그 메뉴만 켠다.
    || (pathname.startsWith(`${href}/`) && !allMenuItems.some((i) => i.href.startsWith(`${href}/`) && (pathname === i.href || pathname.startsWith(`${i.href}/`))));

function ItemLink({ item, pathname, collapsed, onNavigate }: {
  item: MenuItem; pathname: string; collapsed?: boolean; onNavigate?: () => void;
}) {
  const active = isActive(pathname, item.href);
  const Icon = ICONS[item.id];
  const color = active
    ? 'bg-orange-600 text-white'
    : item.status === 'soon' ? 'text-stone-500 hover:bg-stone-100' : 'text-stone-800 hover:bg-orange-50';
  return (
    <Link
      href={item.href}
      onClick={onNavigate}
      title={collapsed ? item.label : undefined}
      aria-label={collapsed ? item.label : undefined}
      aria-current={active ? 'page' : undefined}
      className={`flex min-h-10 items-center gap-3 rounded-xl px-3 text-sm ${color}`}
    >
      {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
      {!collapsed && item.status === 'soon' && (
        <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] ${active ? 'bg-white/20' : 'bg-stone-100 text-stone-500'}`}>
          준비중
        </span>
      )}
    </Link>
  );
}

/** 펼친 소메뉴가 화면 밖에 있으면 보이는 곳까지 스크롤한다. */
const showWhole = (el: HTMLDivElement | null) => el?.scrollIntoView({ block: 'nearest' });

function Nav({ role, collapsed, onExpand, onNavigate }: {
  role: Role; collapsed?: boolean; onExpand?: () => void; onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const activeGroup = [...menuGroups, settingsGroup].find((g) => g.items.some((i) => isActive(pathname, i.href)))?.id ?? null;
  // 큰 메뉴는 하나만 펼친다. 다른 화면으로 가면 그 화면이 있는 메뉴를 펼친다.
  const [openId, setOpenId] = useState(activeGroup);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    if (activeGroup) setOpenId(activeGroup);
  }

  const renderGroup = (group: MenuGroup) => {
    const items = visibleItems(group.items, role);
    if (items.length === 0) return null;
    const hasActive = group.id === activeGroup;
    const isOpen = !collapsed && openId === group.id;
    const Icon = ICONS[group.id];
    return (
      <div key={group.id}>
        <button
          type="button"
          title={collapsed ? group.label : undefined}
          aria-label={collapsed ? group.label : undefined}
          aria-expanded={isOpen}
          onClick={() => {
            setOpenId(isOpen ? null : group.id);
            if (collapsed) onExpand?.();
          }}
          className={`flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-semibold hover:bg-stone-100 ${hasActive ? 'text-orange-700' : 'text-stone-700'}`}
        >
          {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
          {!collapsed && <span className="flex-1">{group.label}</span>}
          {!collapsed && <ChevronDown aria-hidden className={`size-4 text-stone-400 transition-transform ${isOpen ? 'rotate-180' : ''}`} />}
        </button>
        {isOpen && (
          <div ref={showWhole} className="ml-5 mt-0.5 space-y-0.5 border-l border-stone-200 pl-2">
            {items.map((item) => <ItemLink key={item.id} item={item} pathname={pathname} onNavigate={onNavigate} />)}
          </div>
        )}
      </div>
    );
  };

  return (
    <nav aria-label="주 메뉴" className="thin-scroll flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain p-3">
      {visibleItems(topMenu, role).map((item) => (
        <ItemLink key={item.id} item={item} pathname={pathname} collapsed={collapsed} onNavigate={onNavigate} />
      ))}
      <div className="my-2 shrink-0 border-t border-stone-200" />
      {menuGroups.map(renderGroup)}
      <div className="my-2 shrink-0 border-t border-stone-200" />
      {renderGroup(settingsGroup)}
    </nav>
  );
}

function MobileMenu({ role }: { role: Role }) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = () => ref.current?.close();
  return (
    <>
      <button type="button" aria-label="메뉴 열기" onClick={() => ref.current?.showModal()} className="grid size-10 place-items-center rounded-xl hover:bg-stone-100 lg:hidden">
        <Menu aria-hidden className="size-5" />
      </button>
      <dialog
        ref={ref}
        aria-label="메뉴"
        onClick={(e) => e.target === e.currentTarget && close()}
        className="m-0 h-dvh max-h-none w-[280px] max-w-[85vw] bg-white text-stone-900 backdrop:bg-black/40 lg:hidden"
      >
        <div className="flex h-full flex-col">
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-stone-200 px-4">
            <span className="font-bold text-orange-700">디엠 ERP</span>
            <button type="button" aria-label="메뉴 닫기" onClick={close} className="grid size-10 place-items-center rounded-xl hover:bg-stone-100">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <Nav role={role} onNavigate={close} />
        </div>
      </dialog>
    </>
  );
}

type AppNavigation = { canGoBack: boolean };

/** 바로 전 화면으로 간다. 갈 곳이 없으면 홈으로 간다. */
function BackButton() {
  const router = useRouter();
  const back = () => {
    const navigation = (window as { navigation?: AppNavigation }).navigation;
    if (navigation ? navigation.canGoBack : window.history.length > 1) router.back();
    else router.push('/');
  };
  return (
    <button type="button" onClick={back} aria-label="뒤로 가기" className="inline-flex h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-2 text-sm font-medium text-stone-700 hover:bg-stone-100 sm:border sm:border-stone-200 sm:px-3">
      <ArrowLeft aria-hidden className="size-4" /><span className="hidden sm:inline">뒤로</span>
    </button>
  );
}

function UserMenu({ user }: { user: ShellUser }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, []);
  return (
    <details ref={ref} className="relative">
      <summary aria-label={`내 계정 ${user.name}`} className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-xl px-3 text-sm hover:bg-stone-100 [&::-webkit-details-marker]:hidden">
        <UserRound aria-hidden className="size-5 text-stone-600 md:hidden" />
        <span className="hidden max-w-48 truncate font-medium md:block">{user.name}</span>
        <ChevronDown aria-hidden className="hidden size-4 text-stone-400 md:block" />
      </summary>
      <div className="absolute right-0 mt-1 w-60 rounded-2xl border border-stone-200 bg-white p-2 shadow-lg">
        <div className="px-3 py-2 text-sm">
          <p className="break-all">{user.email}</p>
          <p className="mt-0.5 text-stone-500">{ROLE_LABEL[user.role]}</p>
        </div>
        <form action={signOut}>
          <button type="submit" className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-sm hover:bg-stone-100">
            <LogOut aria-hidden className="size-4" /> 로그아웃
          </button>
        </form>
      </div>
    </details>
  );
}

export function AppShell({ user, siteName, children }: { user: ShellUser; siteName: string; children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <div className="flex min-h-dvh">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-stone-200 bg-white lg:flex ${collapsed ? 'w-16' : 'w-[260px]'}`}>
        <div className={`flex h-14 shrink-0 items-center border-b border-stone-200 px-3 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          {!collapsed && <span className="pl-1 font-bold text-orange-700">디엠 ERP</span>}
          <button
            type="button"
            aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'}
            onClick={() => setCollapsed((c) => !c)}
            className="grid size-10 place-items-center rounded-xl text-stone-500 hover:bg-stone-100"
          >
            <Toggle aria-hidden className="size-5" />
          </button>
        </div>
        <Nav role={user.role} collapsed={collapsed} onExpand={() => setCollapsed(false)} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-stone-200 bg-white px-2 sm:px-4">
          <MobileMenu role={user.role} />
          {pathname !== '/' && <BackButton />}
          <GlobalSearch role={user.role} />
          <span className="ml-auto hidden whitespace-nowrap text-sm text-stone-500 md:block">{siteName}</span>
          <div className="shrink-0"><UserMenu user={user} /></div>
        </header>
        <main className="flex-1 px-4 pb-24 pt-6 lg:px-8 lg:pb-10">{children}</main>
      </div>

      <nav aria-label="하단 탭" className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {visibleItems(topMenu, user.role).map((tab) => {
          const active = isActive(pathname, tab.href);
          const Icon = ICONS[tab.id];
          return (
            <Link key={tab.id} href={tab.href} aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center gap-1 py-2 text-xs ${active ? 'font-semibold text-orange-700' : 'text-stone-500'}`}>
              <Icon aria-hidden className="size-5" />
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
