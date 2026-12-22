import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { PROFILE_FIELDS } from "@/components/corp/fields";
import { ProfileDialog } from "@/components/corp/profile-form";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatKoDate, todaySeoul } from "@/lib/utils";

export const metadata = { title: "법인정보" };

export default function ProfilePage() {
  return (
    <>
      <PageHeader title="법인정보" description="2. 법인관리 › 법인정보. 모든 양식이 이 값을 발행일 기준으로 가져갑니다." />
      <Streamed><Body /></Streamed>
    </>
  );
}

async function Body() {
  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data: rows, error } = await supabase
    .from("company_profiles")
    .select("*")
    .is("deleted_at", null)
    .order("effective_from", { ascending: false });
  if (error) throw error;
  const today = todaySeoul();
  const current = rows?.find((r) => r.effective_from <= today);
  const upcoming = rows?.filter((r) => r.effective_from > today) ?? [];

  const show = (v: unknown, key: string) => {
    if (v == null || v === "") return <span className="font-medium text-destructive">확인 필요</span>;
    if (key === "capital") return `${Number(v).toLocaleString("ko-KR")}원`;
    if (key === "founded_on") return formatKoDate(String(v));
    return String(v);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>현재 적용 중</CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">
              {current ? `${formatKoDate(current.effective_from)}부터 적용` : "적용 중인 회사정보가 없습니다."}
            </p>
          </div>
          {user.isAdmin && current && <ProfileDialog mode="add" row={current} today={today} />}
        </CardHeader>
        {current && (
          <CardContent>
            <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3">
              {PROFILE_FIELDS.filter((f) => f.key !== "note").map((f) => (
                <div key={f.key} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className="mt-0.5 break-words text-sm">{show(current[f.key], f.key)}</dd>
                </div>
              ))}
            </dl>
            {current.note && <p className="mt-4 rounded-xl bg-muted p-3 text-xs text-muted-foreground">{current.note}</p>}
          </CardContent>
        )}
      </Card>

      {upcoming.length > 0 && (
        <Card className="border-primary/30 bg-secondary/40">
          <CardContent className="pt-5 text-sm">
            <p className="font-medium">예정된 변경</p>
            <ul className="mt-1 list-disc pl-5">
              {upcoming.map((r) => (
                <li key={r.id}>{formatKoDate(r.effective_from)}부터 상호 &lsquo;{r.legal_name}&rsquo;</li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>변경 이력</CardTitle></CardHeader>
        <CardContent className="px-2 sm:px-5">
          <Table>
            <THead>
              <tr><TH>시행일</TH><TH>법인명</TH><TH>대표자</TH><TH>사업자번호</TH><TH>상태</TH>{user.isAdmin && <TH />}</tr>
            </THead>
            <TBody>
              {rows!.map((r) => (
                <TR key={r.id}>
                  <TD className="whitespace-nowrap tabular-nums">{formatKoDate(r.effective_from)}</TD>
                  <TD className="min-w-40">{r.legal_name}</TD>
                  <TD>{r.ceo_name ?? <span className="text-destructive">-</span>}</TD>
                  <TD className="tabular-nums">{r.biz_no ?? <span className="text-destructive">-</span>}</TD>
                  <TD>
                    {r.id === current?.id ? <Badge variant="success">적용 중</Badge> : r.effective_from > today ? <Badge>예정</Badge> : <Badge variant="muted">지난 값</Badge>}
                  </TD>
                  {user.isAdmin && <TD className="text-right"><ProfileDialog mode="correct" row={r} today={today} /></TD>}
                </TR>
              ))}
            </TBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
