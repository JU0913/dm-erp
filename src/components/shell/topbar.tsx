import { Suspense } from "react";
import { LogOut, MapPin } from "lucide-react";
import { getCurrentUser, ROLE_LABEL } from "@/lib/auth";
import { getSelectedSite, listSites } from "@/lib/sites";
import { signOut } from "@/lib/actions/session";
import { MobileMenuButton } from "./mobile-nav";
import { Logo } from "./sidebar";
import { SiteSelect } from "./site-select";

export function TopBar() {
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-2 border-b bg-background/90 px-3 backdrop-blur sm:px-5">
      <MobileMenuButton />
      <div className="lg:hidden">
        <Logo compact />
      </div>
      <div className="ml-auto flex items-center gap-2">
        <Suspense fallback={<div className="h-9 w-36 animate-pulse rounded-xl bg-muted" />}>
          <SiteSwitcher />
        </Suspense>
        <Suspense fallback={<div className="size-9 animate-pulse rounded-full bg-muted" />}>
          <UserMenu />
        </Suspense>
      </div>
    </header>
  );
}

async function SiteSwitcher() {
  const [sites, selected] = await Promise.all([listSites(), getSelectedSite()]);
  if (!selected) return null;
  return (
    <label className="flex items-center gap-1.5 rounded-xl border bg-card pl-2.5 text-sm">
      <MapPin className="size-4 text-primary" aria-hidden />
      <span className="sr-only">사업장</span>
      <SiteSelect sites={sites.map((s) => ({ id: s.id, name: s.name, status: s.status }))} value={selected.id} />
    </label>
  );
}

async function UserMenu() {
  const user = await getCurrentUser();
  const role = user.roles.map((r) => ROLE_LABEL[r]).join(", ") || "권한 없음";
  return (
    <details className="relative">
      <summary
        className="grid size-9 cursor-pointer list-none place-items-center rounded-full bg-secondary text-sm font-bold text-secondary-foreground [&::-webkit-details-marker]:hidden"
        aria-label="내 계정"
      >
        {user.displayName.slice(0, 1)}
      </summary>
      <div className="absolute right-0 top-11 z-40 w-60 rounded-2xl border bg-card p-3 shadow-lg">
        <p className="truncate text-sm font-semibold">{user.displayName}</p>
        <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        <p className="mt-1 text-xs text-primary">{role}</p>
        <form action={signOut} className="mt-3 border-t pt-2">
          <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-muted" type="submit">
            <LogOut className="size-4" /> 로그아웃
          </button>
        </form>
      </div>
    </details>
  );
}
