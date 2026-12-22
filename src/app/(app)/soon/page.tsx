import { Suspense } from "react";
import Link from "next/link";
import { Hammer } from "lucide-react";
import { MENU_GROUPS, TOP_MENU } from "@/config/menu";
import { Button } from "@/components/ui/button";

export const metadata = { title: "준비중" };

export default function SoonPage({ searchParams }: PageProps<"/soon">) {
  return (
    <Suspense fallback={null}>
      <SoonBody searchParams={searchParams} />
    </Suspense>
  );
}

async function SoonBody({ searchParams }: { searchParams: PageProps<"/soon">["searchParams"] }) {
  const m = (await searchParams).m;
  const [group, item] = String(Array.isArray(m) ? m[0] : (m ?? "")).split("/");
  const g = MENU_GROUPS.find((x) => x.label === group);
  const info = g?.items.find((i) => i.label === item) ?? TOP_MENU.find((i) => i.label === item);
  return (
    <div className="mx-auto max-w-md rounded-2xl border bg-card p-8 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-secondary text-primary">
        <Hammer className="size-6" />
      </span>
      <h1 className="mt-4 text-lg font-bold">{item || "이 메뉴"}는 준비중입니다</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {g ? `${g.no}. ${g.label} › ` : ""}{item}
        {info?.week ? ` — ${info.week}에 만들 예정입니다.` : ""}
      </p>
      <Button asChild variant="outline" className="mt-5"><Link href="/">홈으로</Link></Button>
    </div>
  );
}
