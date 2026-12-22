import { Suspense } from "react";
import type { Metadata } from "next";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "로그인" };

export default function LoginPage() {
  return (
    <div className="grid min-h-dvh place-items-center bg-gradient-to-b from-orange-50 to-background px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <span className="grid size-14 place-items-center rounded-2xl bg-primary text-lg font-bold text-white shadow-md">DM</span>
          <h1 className="mt-4 text-xl font-bold">디엠 ERP</h1>
          <p className="mt-1 text-sm text-muted-foreground">주식회사 디엠공업사 사내 업무 관리</p>
        </div>
        <div className="rounded-2xl border bg-card p-6 shadow-sm">
          <Suspense fallback={<div className="h-56 animate-pulse rounded-xl bg-muted" />}>
            <LoginForm googleEnabled={process.env.NEXT_PUBLIC_GOOGLE_LOGIN_ENABLED === "true"} />
          </Suspense>
        </div>
        <p className="mt-4 text-center text-xs text-muted-foreground">관리자가 등록한 계정만 사용할 수 있습니다.</p>
      </div>
    </div>
  );
}
