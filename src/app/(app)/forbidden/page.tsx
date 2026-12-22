import Link from "next/link";
import { Button } from "@/components/ui/button";

export const metadata = { title: "권한 없음" };

export default function ForbiddenPage() {
  return (
    <div className="mx-auto max-w-md rounded-2xl border bg-card p-8 text-center">
      <h1 className="text-lg font-bold">이 화면을 볼 권한이 없습니다</h1>
      <p className="mt-2 text-sm text-muted-foreground">필요하면 대표/관리자에게 권한을 요청하세요.</p>
      <Button asChild variant="outline" className="mt-5"><Link href="/">홈으로</Link></Button>
    </div>
  );
}
