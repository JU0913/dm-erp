import { Suspense } from "react";
import { DesktopSidebar } from "@/components/shell/sidebar";
import { BottomTabs } from "@/components/shell/mobile-nav";
import { TopBar } from "@/components/shell/topbar";

export default function AppLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-dvh">
      {/* 메뉴는 현재 주소를 읽으므로 경계 안에서 그린다 */}
      <Suspense fallback={<aside className="sticky top-0 hidden h-dvh w-[260px] shrink-0 border-r bg-sidebar lg:block" />}>
        <DesktopSidebar />
      </Suspense>
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main className="mx-auto w-full max-w-6xl flex-1 px-3 pb-24 pt-4 sm:px-5 lg:pb-10 lg:pt-6">{children}</main>
      </div>
      <Suspense fallback={<div className="fixed inset-x-0 bottom-0 h-14 border-t bg-card lg:hidden" />}>
        <BottomTabs />
      </Suspense>
    </div>
  );
}
