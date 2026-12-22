"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { discardDraft } from "@/lib/actions/documents";

export function DiscardDraftButton({ id }: { id: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-destructive"
      disabled={pending}
      onClick={() => {
        if (!window.confirm("이 초안을 삭제할까요? (기록은 남습니다)")) return;
        start(async () => {
          const r = await discardDraft(id);
          if (!r.ok) return void toast.error(r.error);
          toast.success("초안을 삭제했습니다.");
          router.push("/documents");
        });
      }}
    >
      <Trash2 /> 초안 삭제
    </Button>
  );
}
