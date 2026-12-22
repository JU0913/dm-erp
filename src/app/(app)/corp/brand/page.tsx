import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BrandForm } from "@/components/corp/brand-form";
import { getCurrentUser } from "@/lib/auth";
import { withAssetUrls } from "@/lib/documents";
import { createClient } from "@/lib/supabase/server";
import { formatKoDate, todaySeoul } from "@/lib/utils";

export const metadata = { title: "로고·직인" };

export default function BrandPage() {
  return (
    <>
      <PageHeader title="로고·직인" description="문서에 찍히는 로고와 법인 직인, 브랜드 색을 시행일별로 관리합니다." />
      <Streamed><Body /></Streamed>
    </>
  );
}

async function Body() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: rows, error } = await supabase.from("brand_assets").select("*").is("deleted_at", null).order("effective_from", { ascending: false });
  if (error) throw error;
  const today = todaySeoul();
  const current = rows?.find((r) => r.effective_from <= today);
  const withUrls = await Promise.all((rows ?? []).map(async (r) => ({ ...r, ...(await withAssetUrls({ brand: r }, "signed")).brand })));

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader><CardTitle>이력</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {withUrls.map((r) => (
            <div key={r.id} className="flex items-center gap-4 rounded-xl border p-3">
              <div className="grid size-16 place-items-center rounded-lg bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소의 서명 URL */}
                {r.logo_url ? <img src={r.logo_url} alt="로고" className="max-h-14 max-w-14 object-contain" /> : <span className="text-xs text-muted-foreground">로고 없음</span>}
              </div>
              <div className="grid size-16 place-items-center rounded-lg bg-muted">
                {/* eslint-disable-next-line @next/next/no-img-element -- 비공개 저장소의 서명 URL */}
                {r.seal_url ? <img src={r.seal_url} alt="직인" className="max-h-14 max-w-14 object-contain" /> : <span className="text-xs text-muted-foreground">직인 없음</span>}
              </div>
              <div className="min-w-0 flex-1 text-sm">
                <p className="font-medium tabular-nums">{formatKoDate(r.effective_from)}부터</p>
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span className="inline-block size-3 rounded-full" style={{ background: r.primary_color }} /> {r.primary_color}
                </p>
                {r.note && <p className="truncate text-xs text-muted-foreground">{r.note}</p>}
              </div>
              {r.id === current?.id ? <Badge variant="success">적용 중</Badge> : r.effective_from > today ? <Badge>예정</Badge> : null}
            </div>
          ))}
        </CardContent>
      </Card>
      {user.isAdmin && (
        <Card>
          <CardHeader><CardTitle>새 로고·직인 등록</CardTitle></CardHeader>
          <CardContent><BrandForm today={today} color={current?.primary_color ?? "#F97316"} /></CardContent>
        </Card>
      )}
    </div>
  );
}
