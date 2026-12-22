"use client";

import { useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Ban, Download, FilePen, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { createRevision, voidDocument } from "@/lib/actions/documents";
import { A4Frame, type A4FrameHandle } from "./a4-frame";

export function DocumentViewer({
  id, html, title, canRevise, canVoid, isLatest,
}: {
  id: string; html: string; title: string; canRevise: boolean; canVoid: boolean; isLatest: boolean;
}) {
  const router = useRouter();
  const frame = useRef<A4FrameHandle>(null);
  const [pending, start] = useTransition();
  const [voidOpen, setVoidOpen] = useState(false);
  const [reason, setReason] = useState("");

  const onRevise = () =>
    start(async () => {
      const r = await createRevision(id);
      if (!r.ok) return void toast.error(r.error);
      router.push(`/documents/${r.data.id}`);
    });

  const onVoid = () =>
    start(async () => {
      const r = await voidDocument(id, reason);
      if (!r.ok) return void toast.error(r.error);
      toast.success("폐기했습니다.");
      setVoidOpen(false);
      router.refresh();
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button asChild>
          <a href={`/api/documents/${id}/pdf`} download><Download /> PDF</a>
        </Button>
        <Button variant="outline" onClick={() => frame.current?.print()}><Printer /> 인쇄</Button>
        {isLatest && canRevise && (
          <Button variant="outline" onClick={onRevise} disabled={pending}><FilePen /> 개정본 만들기</Button>
        )}
        {isLatest && canVoid && (
          <Button variant="ghost" className="text-destructive" onClick={() => setVoidOpen(true)}><Ban /> 폐기</Button>
        )}
      </div>
      <A4Frame ref={frame} html={html} title={title} />

      <Dialog open={voidOpen} onOpenChange={setVoidOpen}>
        <DialogContent>
          <DialogTitle>문서를 폐기할까요?</DialogTitle>
          <DialogDescription>폐기한 문서는 기록으로 남고 &lsquo;폐기&rsquo; 표시가 붙습니다. 되돌릴 수 없습니다.</DialogDescription>
          <Textarea placeholder="폐기 사유 (필수)" value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="flex justify-end gap-2">
            <DialogClose asChild><Button variant="outline">취소</Button></DialogClose>
            <Button variant="destructive" onClick={onVoid} disabled={pending || !reason.trim()}>폐기</Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
