import { MapPin, Phone } from "lucide-react";
import { PageHeader, Streamed } from "@/components/page";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { RemoveSiteButton, SiteDialog } from "@/components/corp/site-form";
import { getCurrentUser } from "@/lib/auth";
import { listSites } from "@/lib/sites";
import { formatKoDate } from "@/lib/utils";

export const metadata = { title: "사업장" };

const STATUS_VARIANT = { 운영: "success", 예정: "default", 이전: "muted" } as const;

export default function SitesPage() {
  return (
    <Streamed><Body /></Streamed>
  );
}

async function Body() {
  const user = await getCurrentUser();
  const sites = await listSites();
  return (
    <>
      <PageHeader
        title="사업장"
        description="6. 사업관리 › 사업장 이전. 이전한 곳, 운영 중인 곳, 신축 예정인 곳을 함께 관리합니다."
        actions={user.isAdmin ? <SiteDialog /> : null}
      />
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {sites.map((s) => (
          <Card key={s.id} className="flex flex-col p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="font-semibold">{s.name}</p>
                <p className="text-xs text-muted-foreground">{s.kind}</p>
              </div>
              <Badge variant={STATUS_VARIANT[s.status]}>{s.status}</Badge>
            </div>
            <div className="mt-3 space-y-1.5 text-sm">
              <p className="flex gap-2"><MapPin className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                <span>{s.address ?? <span className="text-destructive">주소 확인 필요</span>} {s.address_detail ?? <span className="text-xs text-destructive">(상세주소 확인 필요)</span>}</span>
              </p>
              <p className="flex gap-2"><Phone className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                {s.phone ?? <span className="text-destructive">전화 확인 필요</span>}
              </p>
              {(s.opened_on || s.closed_on) && (
                <p className="text-xs text-muted-foreground">
                  {s.opened_on && `개설 ${formatKoDate(s.opened_on)}`} {s.closed_on && `· 이전 ${formatKoDate(s.closed_on)}`}
                </p>
              )}
              {s.note && <p className="rounded-lg bg-muted px-2.5 py-1.5 text-xs text-muted-foreground">{s.note}</p>}
            </div>
            {user.isAdmin && (
              <div className="mt-auto flex justify-end gap-1 pt-4">
                <RemoveSiteButton id={s.id} name={s.name} />
                <SiteDialog site={s} />
              </div>
            )}
          </Card>
        ))}
      </div>
    </>
  );
}
