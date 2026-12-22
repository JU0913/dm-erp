import { signOut } from "@/lib/actions/session";
import { Button } from "@/components/ui/button";

export const metadata = { title: "등록되지 않은 계정" };

export default function NoAccessPage() {
  return (
    <div className="grid min-h-dvh place-items-center px-4">
      <div className="max-w-sm rounded-2xl border bg-card p-6 text-center shadow-sm">
        <h1 className="text-lg font-bold">등록되지 않은 계정입니다</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          로그인은 되었지만 ERP 사용자로 등록되어 있지 않습니다. 관리자에게 이 이메일의 등록을 요청하세요.
        </p>
        <form action={signOut} className="mt-5">
          <Button variant="outline" type="submit">다른 계정으로 로그인</Button>
        </form>
      </div>
    </div>
  );
}
