'use client';

import {
  ArrowLeft, Bell, Building2, CalendarCheck, Car, ChevronDown, ChevronRight, FolderOpen, Handshake, House, KeyRound, LogOut, Menu, Package,
  PanelLeftClose, PanelLeftOpen, Settings, Sparkles, UserRound, Users, Wallet, X, type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { signOut } from '@/app/login/actions';
import { Intake } from '@/components/intake';
import { GlobalSearch } from '@/components/global-search';
import { clearDrafts } from '@/components/ui/use-draft';
import { bottomMenu, deptPath, findArea, findScreen, isFolder, menuGroups, settingsGroup, topMenu, visibleItems, visibleNodes, type MenuGroup, type MenuItem, type MenuNode } from '@/config/menu';
import { formatDay } from '@/lib/dates';
import { ROLE_LABEL, type Role } from '@/lib/roles';
import { PASSWORD_LOGIN } from '@/lib/supabase/env';

const ICONS: Record<string, LucideIcon> = {
  home: House, tasks: CalendarCheck, documents: FolderOpen, ai: Sparkles, legal: Building2, hr: Users, finance: Wallet, repair: Car, partner: Handshake, general: Package, settings: Settings,
};

type ShellUser = { name: string; email: string; role: Role };

/** 지금 화면이 속한 메뉴와 거기까지의 폴더. */
function here(pathname: string) {
  const dept = pathname.match(/^\/dept\/([a-z]+)$/)?.[1];
  const area = pathname.match(/^\/area\/([a-z]+)$/)?.[1];
  if (area) return { screen: undefined, dept: undefined, group: findArea(area)?.group.id ?? null, menu: area, folders: [area] };
  const screen = dept ? undefined : findScreen(pathname);
  return { screen, dept, group: dept ?? screen?.group?.id ?? null, menu: screen?.menu.id, folders: screen?.trail.map((t) => t.id) ?? [] };
}

/** 로고. 어느 화면에서나 누르면 전체 홈으로 간다. */
function Logo({ small, onNavigate }: { small?: boolean; onNavigate?: () => void }) {
  return (
    <Link href="/" onClick={onNavigate} aria-label="DM 로고, 전체 홈으로" className="flex min-w-0 items-center gap-2.5 rounded-xl p-1 hover:bg-stone-100">
      <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-xl bg-stone-900 text-sm font-extrabold tracking-tight text-white">DM</span>
      {!small && <span className="min-w-0 leading-tight"><span className="block truncate text-[15px] font-bold">DM AI OFFICE</span><span className="block truncate text-xs text-stone-500">디엠공업사</span></span>}
    </Link>
  );
}

function ItemLink({ item, active, collapsed, onNavigate }: { item: MenuItem; active: boolean; collapsed?: boolean; onNavigate?: () => void }) {
  const Icon = ICONS[item.id];
  return (
    <Link href={item.href} onClick={onNavigate} title={collapsed ? item.label : undefined} aria-label={collapsed ? item.label : undefined} aria-current={active ? 'page' : undefined}
      className={`flex min-h-9 items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm ${active ? 'bg-orange-100 font-semibold text-orange-800' : 'text-stone-700 hover:bg-stone-100'}`}>
      {Icon && <Icon aria-hidden className="size-4 shrink-0" />}
      {!collapsed && <span className="flex-1">{item.label}</span>}
      {!collapsed && item.status === 'soon' && <span className="text-xs font-normal text-stone-500">준비중</span>}
    </Link>
  );
}

/** 펼친 메뉴가 화면 밖에 있으면 보이는 곳까지 스크롤한다. */
const showWhole = (el: HTMLElement | null) => el?.scrollIntoView({ block: 'nearest' });

function Nav({ role, collapsed, onExpand, onNavigate }: { role: Role; collapsed?: boolean; onExpand?: () => void; onNavigate?: () => void }) {
  const pathname = usePathname();
  const at = here(pathname);
  // 큰 메뉴는 하나만 펼친다. 다른 화면으로 가면 그 화면이 있는 곳까지 펼친다.
  const [openId, setOpenId] = useState(at.group);
  const [folders, setFolders] = useState<string[]>(at.folders);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    if (at.group) setOpenId(at.group);
    if (at.folders.length) setFolders(at.folders);
  }
  const renderNodes = (nodes: MenuNode[], siblings: string[]): ReactNode => nodes.map((node) => {
    if (!isFolder(node)) return <ItemLink key={node.id} item={node} active={node.id === at.menu} onNavigate={onNavigate} />;
    const open = folders.includes(node.id);
    return (
      <div key={node.id}>
        {(() => {
          const toggle = () => setFolders((f) => (open ? f.filter((x) => x !== node.id) : [...f.filter((x) => !siblings.includes(x)), node.id]));
          const tone = node.id === at.menu ? 'bg-orange-100 font-semibold text-orange-800' : at.folders.includes(node.id) ? 'font-semibold text-orange-800 hover:bg-stone-100' : 'text-stone-700 hover:bg-stone-100';
          const arrow = <ChevronRight aria-hidden className={`size-3.5 shrink-0 text-stone-400 transition-transform ${open ? 'rotate-90' : ''}`} />;
          // 메인화면이 있는 폴더는 이름을 누르면 그 화면이 열리고, 화살표로 펼친다.
          return node.href ? (
            <div className="flex items-center gap-0.5">
              <Link href={node.href} onClick={() => { if (!open) toggle(); onNavigate?.(); }} aria-current={node.id === at.menu ? 'page' : undefined} className={`flex min-h-9 min-w-0 flex-1 items-center rounded-xl px-3 py-1.5 text-sm ${tone}`}>{node.label}</Link>
              <button type="button" aria-label={`${node.label} 하위 메뉴`} aria-expanded={open} onClick={toggle} className="grid size-9 shrink-0 place-items-center rounded-xl hover:bg-stone-100">{arrow}</button>
            </div>
          ) : <button type="button" aria-expanded={open} onClick={toggle} className={`flex min-h-9 w-full items-center gap-2 rounded-xl px-3 py-1.5 text-left text-sm ${tone}`}><span className="flex-1">{node.label}</span>{arrow}</button>;
        })()}
        {open && <div className="ml-3 border-l border-stone-200 pl-1.5">{renderNodes(node.nodes, node.nodes.filter(isFolder).map((n) => n.id))}</div>}
      </div>
    );
  });
  const renderGroup = (group: MenuGroup, hasBoard = false) => {
    const nodes = visibleNodes(group.nodes, role);
    if (!nodes.length) return null;
    const isOpen = !collapsed && openId === group.id;
    const Icon = ICONS[group.id];
    const tone = at.dept === group.id ? 'bg-orange-100 text-orange-800' : at.group === group.id ? 'text-orange-800 hover:bg-stone-100' : 'text-stone-800 hover:bg-stone-100';
    const inside = <><Icon aria-hidden className="size-4 shrink-0" />{!collapsed && <span className="flex-1">{group.label}</span>}</>;
    const shared = 'flex min-h-9 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 py-1.5 text-left text-sm font-semibold';
    return (
      <div key={group.id}>
        <div className="flex items-center gap-0.5">
          {hasBoard ? <Link href={deptPath(group.id)} onClick={() => { setOpenId(group.id); onNavigate?.(); }} title={collapsed ? group.label : undefined} aria-label={collapsed ? group.label : undefined} aria-current={at.dept === group.id ? 'page' : undefined} className={`${shared} ${tone}`}>{inside}</Link>
            : <button type="button" onClick={() => { setOpenId(isOpen ? null : group.id); if (collapsed) onExpand?.(); }} title={collapsed ? group.label : undefined} aria-label={collapsed ? group.label : undefined} aria-expanded={isOpen} className={`${shared} ${tone}`}>{inside}</button>}
          {!collapsed && hasBoard && <button type="button" aria-label={`${group.label} 하위 메뉴`} aria-expanded={isOpen} onClick={() => setOpenId(isOpen ? null : group.id)} className="grid size-9 shrink-0 place-items-center rounded-xl text-stone-400 hover:bg-stone-100"><ChevronDown aria-hidden className={`size-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} /></button>}
        </div>
        {isOpen && <div ref={showWhole} className="mb-1 ml-5 mt-0.5 border-l border-stone-200 pl-1.5">{renderNodes(nodes, nodes.filter(isFolder).map((n) => n.id))}</div>}
      </div>
    );
  };
  const links = (items: MenuItem[]) => visibleItems(items, role).map((item) => <ItemLink key={item.id} item={item} active={item.id === at.menu} collapsed={collapsed} onNavigate={onNavigate} />);
  return (
    <nav aria-label="주 메뉴" className="thin-scroll flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overscroll-contain p-2.5">
      {links(topMenu)}
      <div className="my-1.5 shrink-0 border-t border-stone-200" />
      {menuGroups.map((g) => renderGroup(g, true))}
      <div className="my-1.5 shrink-0 border-t border-stone-200" />
      {links(bottomMenu)}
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
            <Logo onNavigate={close} />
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

/** 펼친 상자는 바깥을 누르면 닫는다. */
function useCloseOutside(ref: RefObject<HTMLDetailsElement | null>) {
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) ref.current.open = false;
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [ref]);
}

function UserMenu({ user }: { user: ShellUser }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useCloseOutside(ref);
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
        {PASSWORD_LOGIN && (
          <Link href="/password" className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-sm hover:bg-stone-100">
            <KeyRound aria-hidden className="size-4" /> 비밀번호 바꾸기
          </Link>
        )}
        <form action={signOut} onSubmit={clearDrafts}>
          <button type="submit" className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 text-sm hover:bg-stone-100">
            <LogOut aria-hidden className="size-4" /> 로그아웃
          </button>
        </form>
      </div>
    </details>
  );
}

type Alerts = { count: number; items: { key: string; title: string; sub: string; when: string; href: string }[] };
/** 기한이 지났거나 3일 안인 일. 화면을 옮길 때마다 다시 센다. */
function AlertMenu() {
  const pathname = usePathname();
  const [alerts, setAlerts] = useState<Alerts | null>(null);
  const [failed, setFailed] = useState(false);
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const abort = new AbortController();
    const load = async () => {
      try {
        const response = await fetch('/api/alerts', { signal: abort.signal });
        if (!response.ok || response.redirected) throw new Error();
        setAlerts(await response.json());
        setFailed(false);
      } catch { if (!abort.signal.aborted) setFailed(true); }
    };
    void load();
    window.addEventListener('focus', load);
    return () => { abort.abort(); window.removeEventListener('focus', load); };
  }, [pathname]);
  useCloseOutside(ref);
  return (
    <details ref={ref} className="relative">
      <summary aria-label={`알림 ${alerts?.count ?? 0}건`} className="relative grid size-10 cursor-pointer list-none place-items-center rounded-xl hover:bg-stone-100 [&::-webkit-details-marker]:hidden">
        <Bell aria-hidden className="size-5 text-stone-600" />
        {Boolean(alerts?.count) && <span aria-hidden className="absolute right-0.5 top-0.5 min-w-4 rounded-full bg-red-600 px-1 text-center text-[10px] font-bold leading-4 text-white">{alerts!.count > 99 ? '99+' : alerts!.count}</span>}
      </summary>
      <div className="fixed inset-x-2 top-14 z-30 rounded-2xl border border-stone-200 bg-white p-1.5 shadow-lg sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-1 sm:w-80">
        <p className="px-3 py-2 text-sm font-semibold">기한 알림 {alerts?.count ?? 0}건</p>
        {failed ? <p className="px-3 pb-3 text-sm text-red-700">알림을 불러오지 못했습니다. 화면을 새로 고쳐 주세요.</p> : !alerts?.count && <p className="px-3 pb-3 text-sm text-stone-500">기한이 지났거나 3일 안에 끝낼 일이 없습니다.</p>}
        <ul>{alerts?.items.map((i) => (
          <li key={i.key}><Link href={i.href} onClick={() => { if (ref.current) ref.current.open = false; }} className="flex min-h-11 items-center gap-3 rounded-xl px-3 py-1.5 text-sm hover:bg-orange-50">
            <span className="min-w-0 flex-1"><span className="block truncate">{i.title}</span><span className="block truncate text-xs text-stone-500">{i.sub}</span></span><span className="shrink-0 text-xs font-medium text-red-700">{i.when}</span></Link></li>
        ))}</ul>
        {alerts && alerts.count > alerts.items.length && <Link href="/tasks?f=urgent" onClick={() => { if (ref.current) ref.current.open = false; }} className="block px-3 py-2 text-sm font-medium text-orange-700 hover:underline">긴급 업무 모두 보기</Link>}
      </div>
    </details>
  );
}

/** 한 메뉴에 화면이 여러 개면 탭으로 오간다. */
function ScreenTabs({ screen, tabs }: { screen: ReturnType<typeof here>['screen']; tabs: MenuItem[] }) {
  return (
    <nav aria-label={`${screen!.menu.label} 탭`} className="thin-scroll mb-4 flex h-10 gap-1 overflow-x-auto border-b border-stone-200">
      {tabs.map((t) => <Link key={t.id} href={t.href} aria-current={t.id === screen!.id ? 'page' : undefined} className={`inline-flex min-h-10 shrink-0 items-center border-b-2 px-3 text-sm ${t.id === screen!.id ? 'border-orange-600 font-semibold text-orange-800' : 'border-transparent text-stone-600 hover:text-stone-900'}`}>{t.label}</Link>)}
    </nav>
  );
}

export function AppShell({ user, siteName, today, children }: { user: ShellUser; siteName: string; today: string; children: ReactNode }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  const at = here(pathname);
  const tabs = visibleItems(at.screen?.menu.tabs ?? [], user.role);
  const hasTabs = tabs.length > 1;

  return (
    <div className="flex min-h-dvh">
      <aside className={`sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-stone-200 bg-white lg:flex ${collapsed ? 'w-16' : 'w-60'}`}>
        <div className={`flex shrink-0 items-center border-b border-stone-200 px-2.5 ${collapsed ? 'flex-col gap-1 py-2' : 'h-14 justify-between'}`}>
          <Logo small={collapsed} />
          <button type="button" aria-label={collapsed ? '사이드바 펼치기' : '사이드바 접기'} onClick={() => setCollapsed((c) => !c)} className="grid size-9 shrink-0 place-items-center rounded-xl text-stone-500 hover:bg-stone-100">
            <Toggle aria-hidden className="size-5" />
          </button>
        </div>
        <Nav role={user.role} collapsed={collapsed} onExpand={() => setCollapsed(false)} />
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-stone-200 bg-white px-2 sm:gap-3 sm:px-4">
          <MobileMenu role={user.role} />
          {pathname !== '/' && <BackButton />}
          <GlobalSearch role={user.role} />
          <span className="ml-auto hidden whitespace-nowrap text-sm tabular-nums text-stone-500 md:block">{formatDay(today)}{siteName && <span className="ml-3 hidden 2xl:inline">{siteName}</span>}</span>
          <div className="flex shrink-0 items-center">{user.role === 'admin' && <><Intake /><AlertMenu /></>}<UserMenu user={user} /></div>
        </header>
        {/* 한 화면 맞춤(fitPage)이 높이를 계산할 수 있게 탭의 높이를 알려준다. */}
        <main style={{ '--tabs': hasTabs ? '3.5rem' : '0rem' } as CSSProperties} className="flex-1 px-4 pb-24 pt-5 lg:px-6 lg:pb-5">{hasTabs && <ScreenTabs screen={at.screen} tabs={tabs} />}{children}</main>
      </div>

      <nav aria-label="하단 탭" className="fixed inset-x-0 bottom-0 z-20 grid auto-cols-fr grid-flow-col border-t border-stone-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {visibleItems([...topMenu, bottomMenu[0]], user.role).map((tab) => {
          const active = tab.id === at.menu;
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
