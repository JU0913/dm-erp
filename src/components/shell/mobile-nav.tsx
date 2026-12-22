"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Dialog as D } from "radix-ui";
import { Menu, X } from "lucide-react";
import { TOP_MENU, soonHref } from "@/config/menu";
import { cn } from "@/lib/utils";
import { ICONS } from "./icons";
import { Logo, SidebarNav } from "./sidebar";

export function MobileMenuButton() {
  const [open, setOpen] = useState(false);
  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Trigger className="grid size-10 place-items-center rounded-xl hover:bg-muted lg:hidden" aria-label="메뉴 열기">
        <Menu className="size-5" />
      </D.Trigger>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 lg:hidden" />
        <D.Content className="fixed inset-y-0 left-0 z-50 flex w-[86%] max-w-[320px] flex-col bg-sidebar shadow-xl lg:hidden">
          <D.Title className="sr-only">메뉴</D.Title>
          <D.Description className="sr-only">업무 메뉴</D.Description>
          <div className="flex h-16 items-center justify-between px-4">
            <Logo />
            <D.Close className="grid size-9 place-items-center rounded-xl hover:bg-muted" aria-label="메뉴 닫기">
              <X className="size-5" />
            </D.Close>
          </div>
          <SidebarNav onNavigate={() => setOpen(false)} />
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

export function BottomTabs() {
  const pathname = usePathname();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
      aria-label="빠른 메뉴"
    >
      {TOP_MENU.map((m) => {
        const Icon = ICONS[m.icon];
        const active = m.href ? (m.href === "/" ? pathname === "/" : pathname.startsWith(m.href)) : false;
        return (
          <Link
            key={m.label}
            href={m.href ?? soonHref("기본", m.label)}
            className={cn("flex flex-col items-center gap-0.5 py-2 text-[11px]", active ? "text-primary" : "text-muted-foreground")}
          >
            <Icon className="size-5" />
            {m.label}
          </Link>
        );
      })}
    </nav>
  );
}
