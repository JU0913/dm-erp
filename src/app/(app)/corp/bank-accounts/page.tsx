import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TBody, TD, TH, THead, TR } from "@/components/ui/table";
import { BankForm } from "@/components/corp/bank-form";
import { getCurrentUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { formatKoDate, todaySeoul } from "@/lib/utils";

export const metadata = { title: "계좌" };

export default function BankPage() {
  return (
    <>
      <PageHeader title="계좌" description="견적서·거래명세서에 들어가는 입금 계좌입니다. 대표/관리자와 부서담당만 볼 수 있습니다." />
      <Streamed><Body /></Streamed>
    </>
  );
}

async function Body() {
  const user = await getCurrentUser();
  if (!user.isAdmin && !user.isManager) {
    return <Card className="p-6 text-sm text-muted-foreground">계좌 정보는 대표/관리자와 부서담당만 볼 수 있습니다.</Card>;
  }
  const supabase = await createClient();
  const { data: rows, error } = await supabase.from("bank_accounts").select("*").is("deleted_at", null).order("effective_from", { ascending: false });
  if (error) throw error;
  const today = todaySeoul();
  const currentIds = new Set<string>();
  for (const purpose of new Set(rows?.map((r) => r.purpose))) {
    const cur = rows?.find((r) => r.purpose === purpose && r.effective_from <= today && (!r.ended_on || r.ended_on >= today));
    if (cur) currentIds.add(cur.id);
  }
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader><CardTitle>계좌 이력</CardTitle></CardHeader>
        <CardContent className="px-2 sm:px-5">
          {(rows ?? []).length === 0 ? (
            <p className="px-3 text-sm text-muted-foreground">등록된 계좌가 없습니다. (계좌 정보 확인 필요)</p>
          ) : (
            <Table>
              <THead><tr><TH>시행일</TH><TH>용도</TH><TH>은행</TH><TH>계좌번호</TH><TH>예금주</TH><TH /></tr></THead>
              <TBody>
                {rows!.map((r) => (
                  <TR key={r.id}>
                    <TD className="whitespace-nowrap tabular-nums">{formatKoDate(r.effective_from)}</TD>
                    <TD>{r.purpose}</TD>
                    <TD>{r.bank_name}</TD>
                    <TD className="tabular-nums">{r.account_no}</TD>
                    <TD>{r.holder}</TD>
                    <TD>{currentIds.has(r.id) ? <Badge variant="success">사용 중</Badge> : r.effective_from > today ? <Badge>예정</Badge> : <Badge variant="muted">지난 값</Badge>}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {user.isAdmin && (
        <Card className="max-w-2xl">
          <CardHeader><CardTitle>계좌 등록 / 변경</CardTitle></CardHeader>
          <CardContent><BankForm today={today} /></CardContent>
        </Card>
      )}
    </div>
  );
}
