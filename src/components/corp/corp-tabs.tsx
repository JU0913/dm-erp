"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/corp/profile", label: "법인정보" },
  { href: "/corp/brand", label: "로고·직인" },
  { href: "/corp/bank-accounts", label: "계좌" },
];

export function CorpTabs() {
  const pathname = usePathname();
  return (
    <nav className="mb-4 flex gap-1 overflow-x-auto rounded-xl bg-muted p-1 text-sm sm:w-fit" aria-label="법인관리">
      {TABS.map((t) => (
        <Link
          key={t.href}
          href={t.href}
          className={cn("whitespace-nowrap rounded-lg px-4 py-1.5", pathname === t.href ? "bg-card font-semibold shadow-sm" : "text-muted-foreground hover:text-foreground")}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}
