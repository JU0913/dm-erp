import Link from "next/link";
import { ChevronRight, FileCog, History, Landmark, UserCog } from "lucide-react";
import { PageHeader, Streamed } from "@/components/page";
import { Card } from "@/components/ui/card";
import { AREA_LABEL, getCurrentUser, ROLE_LABEL } from "@/lib/auth";

export const metadata = { title: "설정" };

const ADMIN_LINKS = [
  { href: "/settings/users", label: "사용자·권한", desc: "사용자 등록, 역할, 민감 정보 조회 권한", icon: UserCog },
  { href: "/settings/templates", label: "양식 관리", desc: "양식 10종의 본문·입력 항목, 버전 이력", icon: FileCog },
  { href: "/corp/profile", label: "회사정보", desc: "법인정보, 로고·직인, 계좌 (시행일 이력)", icon: Landmark },
  { href: "/settings/audit", label: "변경 기록", desc: "누가 언제 무엇을 바꿨는지", icon: History },
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader title="설정" />
      <Streamed><Body /></Streamed>
    </>
  );
}

async function Body() {
  const user = await getCurrentUser();
  return (
    <div className="space-y-4">
      <Card className="p-5">
        <p className="text-sm text-muted-foreground">내 계정</p>
        <p className="mt-1 font-semibold">{user.displayName}</p>
        <p className="text-sm text-muted-foreground">{user.email}</p>
        <p className="mt-2 text-sm">
          역할: {user.roles.map((r) => ROLE_LABEL[r]).join(", ") || "없음"}
          {user.isOwner ? " · 대표" : ""}
          {user.grants.length > 0 && ` · 민감 정보: ${user.grants.map((g) => AREA_LABEL[g]).join(", ")}`}
        </p>
      </Card>
      {user.isAdmin && (
        <div className="grid gap-3 sm:grid-cols-2">
          {ADMIN_LINKS.map(({ href, label, desc, icon: Icon }) => (
            <Link key={href} href={href}>
              <Card className="flex items-center gap-4 p-5 transition-shadow hover:shadow-md">
                <span className="grid size-11 place-items-center rounded-xl bg-secondary text-primary"><Icon className="size-5" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{label}</span>
                  <span className="block text-sm text-muted-foreground">{desc}</span>
                </span>
                <ChevronRight className="size-4 text-muted-foreground" />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
