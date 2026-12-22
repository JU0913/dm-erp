"use client";

import { useActionState, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input, Label, NativeSelect, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { removeSite, saveSite } from "@/lib/actions/corp";
import { useFormToast } from "./form-bits";

type SiteRow = {
  id?: string; name?: string; kind?: string; address?: string | null; address_detail?: string | null; phone?: string | null;
  status?: string; opened_on?: string | null; closed_on?: string | null; note?: string | null; sort?: number;
};

export function SiteDialog({ site }: { site?: SiteRow }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(saveSite, null);
  useFormToast(state, () => setOpen(false));
  const s = site ?? {};
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {site ? <Button variant="outline" size="sm">수정</Button> : <Button>사업장 추가</Button>}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-xl overflow-y-auto">
        <DialogTitle>{site ? "사업장 수정" : "사업장 추가"}</DialogTitle>
        <DialogDescription>문서 작성 때 사업장을 고르면 이 주소·전화가 들어갑니다.</DialogDescription>
        <form action={action} className="grid gap-3 sm:grid-cols-2">
          {s.id && <input type="hidden" name="id" value={s.id} />}
          <div className="space-y-1.5"><Label htmlFor="s-name">이름 *</Label><Input id="s-name" name="name" defaultValue={s.name} required /></div>
          <div className="space-y-1.5"><Label htmlFor="s-kind">구분 *</Label><Input id="s-kind" name="kind" defaultValue={s.kind ?? "사업소"} required /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="s-addr">주소</Label><Input id="s-addr" name="address" defaultValue={s.address ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="s-detail">상세주소</Label><Input id="s-detail" name="address_detail" defaultValue={s.address_detail ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="s-phone">전화</Label><Input id="s-phone" name="phone" defaultValue={s.phone ?? ""} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="s-status">상태 *</Label>
            <NativeSelect id="s-status" name="status" defaultValue={s.status ?? "운영"}>
              <option value="운영">운영</option><option value="예정">예정</option><option value="이전">이전</option>
            </NativeSelect>
          </div>
          <div className="space-y-1.5"><Label htmlFor="s-sort">정렬 순서</Label><Input id="s-sort" name="sort" type="number" defaultValue={s.sort ?? 0} /></div>
          <div className="space-y-1.5"><Label htmlFor="s-open">개설일</Label><Input id="s-open" name="opened_on" type="date" defaultValue={s.opened_on ?? ""} /></div>
          <div className="space-y-1.5"><Label htmlFor="s-close">폐쇄(이전)일</Label><Input id="s-close" name="closed_on" type="date" defaultValue={s.closed_on ?? ""} /></div>
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="s-note">메모</Label><Textarea id="s-note" name="note" rows={2} defaultValue={s.note ?? ""} /></div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>취소</Button>
            <Button type="submit" disabled={pending}>저장</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RemoveSiteButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="ghost"
      size="sm"
      className="text-destructive"
      disabled={pending}
      onClick={() => {
        if (!window.confirm(`'${name}' 사업장을 삭제할까요?`)) return;
        start(async () => {
          const r = await removeSite(id);
          if (r?.error) toast.error(r.error);
          else { toast.success(r?.message ?? "삭제했습니다."); router.refresh(); }
        });
      }}
    >
      삭제
    </Button>
  );
}
