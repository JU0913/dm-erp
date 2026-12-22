import { Suspense } from "react";
import { CorpTabs } from "@/components/corp/corp-tabs";

export default function CorpLayout({ children }: LayoutProps<"/corp">) {
  return (
    <>
      <Suspense fallback={<div className="mb-4 h-10 w-72 rounded-xl bg-muted" />}>
        <CorpTabs />
      </Suspense>
      {children}
    </>
  );
}
