"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { ChevronDown, ChevronsLeft, ChevronsRight } from "lucide-react";
import { MENU_GROUPS, SETTINGS_MENU, TOP_MENU, soonHref, type MenuGroup } from "@/config/menu";
import { cn } from "@/lib/utils";
import { ICONS } from "./icons";

function isActive(pathname: string, href?: string) {
  if (!href) return false;
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

function groupHasActive(pathname: string, g: MenuGroup) {
  return g.items.some((i) => isActive(pathname, i.href));
}

export function Logo({ collapsed = false, compact = false }: { collapsed?: boolean; compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 px-1" aria-label="홈으로">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary text-sm font-bold text-white shadow-sm">DM</span>
      {!collapsed && (
        <span className={cn("whitespace-nowrap leading-tight", compact && "hidden sm:block")}>
          <span className="block text-[15px] font-bold">디엠 ERP</span>
          <span className="block text-[11px] text-muted-foreground">사내 업무 관리</span>
        </span>
      )}
    </Link>
  );
}

export function SidebarNav({ collapsed = false, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  // 직접 접고 편 그룹만 기억하고, 나머지는 현재 화면이 속한 그룹을 펼친다
  const [toggled, setToggled] = useState<Record<number, boolean>>({});
  const isOpen = (g: MenuGroup) => toggled[g.no] ?? groupHasActive(pathname, g);

  const itemClass = (active: boolean) =>
    cn(
      "flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
      active ? "bg-primary/10 font-semibold text-primary" : "text-foreground/80 hover:bg-muted",
      collapsed && "justify-center px-0",
    );

  return (
    <nav className="flex flex-1 flex-col gap-1 overflow-y-auto px-3 pb-4" aria-label="주 메뉴">
      {TOP_MENU.map((m) => {
        const Icon = ICONS[m.icon];
        const href = m.href ?? soonHref("기본", m.label);
        return (
          <Link key={m.label} href={href} onClick={onNavigate} className={itemClass(isActive(pathname, m.href))} title={m.label}>
            <Icon className="size-[18px] shrink-0" />
            {!collapsed && <span className="flex-1">{m.label}</span>}
            {!collapsed && !m.href && <SoonBadge />}
          </Link>
        );
      })}

      <div className="my-2 border-t" />

      {MENU_GROUPS.map((g) => {
        const Icon = ICONS[g.icon];
        const ready = g.items.some((i) => i.href);
        const active = groupHasActive(pathname, g);
        if (collapsed) {
          const first = g.items.find((i) => i.href);
          return (
            <Link
              key={g.no}
              href={first?.href ?? soonHref(g.label, g.items[0].label)}
              onClick={onNavigate}
              className={cn(itemClass(active), !ready && "opacity-50")}
              title={`${g.no}. ${g.label}${ready ? "" : " (준비중)"}`}
            >
              <Icon className="size-[18px]" />
            </Link>
          );
        }
        return (
          <div key={g.no}>
            <button
              type="button"
              onClick={() => setToggled((o) => ({ ...o, [g.no]: !isOpen(g) }))}
              aria-expanded={isOpen(g)}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition-colors hover:bg-muted",
                active ? "font-semibold text-foreground" : "text-foreground/80",
                !ready && "text-muted-foreground",
              )}
            >
              <Icon className={cn("size-[18px] shrink-0", active && "text-primary")} />
              <span className="flex-1 truncate">
                <span className="mr-1 text-xs tabular-nums text-muted-foreground">{g.no}</span>
                {g.label}
              </span>
              {!ready && <SoonBadge />}
              <ChevronDown className={cn("size-4 shrink-0 text-muted-foreground transition-transform", isOpen(g) && "rotate-180")} />
            </button>
            {isOpen(g) && (
              <ul className="mb-1 ml-[22px] mt-0.5 border-l pl-3">
                {g.items.map((i) => (
                  <li key={i.label}>
                    <Link
                      href={i.href ?? soonHref(g.label, i.label)}
                      onClick={onNavigate}
                      className={cn(
                        "flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-[13px] transition-colors",
                        isActive(pathname, i.href) ? "bg-primary/10 font-semibold text-primary" : "hover:bg-muted",
                        !i.href && "text-muted-foreground",
                      )}
                    >
                      <span className="flex-1 truncate">{i.label}</span>
                      {!i.href && <SoonBadge small />}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}

      <div className="mt-auto border-t pt-2">
        <Link href={SETTINGS_MENU.href!} onClick={onNavigate} className={itemClass(isActive(pathname, SETTINGS_MENU.href))} title="설정">
          <ICONS.settings className="size-[18px] shrink-0" />
          {!collapsed && <span>설정</span>}
        </Link>
      </div>
    </nav>
  );
}

function SoonBadge({ small = false }: { small?: boolean }) {
  return (
    <span className={cn("shrink-0 rounded-full bg-muted px-1.5 font-medium text-muted-foreground", small ? "text-[10px]" : "text-[11px]")}>
      준비중
    </span>
  );
}

export function DesktopSidebar() {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    // 저장된 접힘 상태 복원 (첫 렌더는 서버와 같게 펼침으로 시작)
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem("dm-sidebar") === "collapsed") setCollapsed(true);
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      localStorage.setItem("dm-sidebar", c ? "open" : "collapsed");
      return !c;
    });
  };
  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r bg-sidebar transition-[width] duration-200 lg:flex",
        collapsed ? "w-[72px]" : "w-[260px]",
      )}
    >
      <div className={cn("flex h-16 items-center px-4", collapsed && "justify-center px-0")}>
        <Logo collapsed={collapsed} />
      </div>
      <SidebarNav collapsed={collapsed} />
      <button
        type="button"
        onClick={toggle}
        className="mx-3 mb-3 flex items-center justify-center gap-2 rounded-xl py-2 text-xs text-muted-foreground hover:bg-muted"
        aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
      >
        {collapsed ? <ChevronsRight className="size-4" /> : <><ChevronsLeft className="size-4" /> 접기</>}
      </button>
    </aside>
  );
}
