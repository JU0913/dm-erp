"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label, Textarea } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { addCompanyProfile, correctCompanyProfile } from "@/lib/actions/corp";
import { PROFILE_FIELDS } from "./fields";
import { useFormToast } from "./form-bits";

type Row = Record<string, string | number | null>;

export function ProfileDialog({ mode, row, today }: { mode: "add" | "correct"; row: Row; today: string }) {
  const [open, setOpen] = useState(false);
  const [state, action, pending] = useActionState(mode === "add" ? addCompanyProfile : correctCompanyProfile, null);
  useFormToast(state, () => setOpen(false));

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {mode === "add" ? <Button>변경 등록</Button> : <Button variant="ghost" size="sm">정정</Button>}
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] max-w-2xl overflow-y-auto">
        <DialogTitle>{mode === "add" ? "회사정보 변경 등록" : "회사정보 정정"}</DialogTitle>
        <DialogDescription>
          {mode === "add"
            ? "시행일부터 새 값이 적용됩니다. 그 전 날짜로 발행하는 문서는 이전 값을 씁니다. (예: 상호 변경)"
            : "입력 실수나 빈칸을 바로잡습니다. 바뀐 내용은 변경 기록에 남고, 이미 발행한 문서는 바뀌지 않습니다."}
        </DialogDescription>
        <form action={action} className="grid gap-3 sm:grid-cols-2">
          {mode === "correct" && <input type="hidden" name="id" value={String(row.id)} />}
          <div className="space-y-1.5 sm:col-span-2">
            <Label htmlFor="effective_from">시행일 *</Label>
            <Input
              id="effective_from"
              name="effective_from"
              type="date"
              required
              defaultValue={mode === "add" ? today : String(row.effective_from ?? "")}
            />
          </div>
          {PROFILE_FIELDS.map((f) => {
            const v = row[f.key];
            const common = { id: f.key, name: f.key, defaultValue: v == null ? "" : String(v), placeholder: f.hint };
            return (
              <div key={f.key} className={f.type === "textarea" ? "space-y-1.5 sm:col-span-2" : "space-y-1.5"}>
                <Label htmlFor={f.key}>{f.label}{f.required && " *"}</Label>
                {f.type === "textarea" ? (
                  <Textarea {...common} rows={2} />
                ) : (
                  <Input {...common} type={f.type === "date" ? "date" : "text"} inputMode={f.type === "number" ? "numeric" : undefined} required={f.required} />
                )}
              </div>
            );
          })}
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>취소</Button>
            <Button type="submit" disabled={pending}>{pending ? "저장 중…" : "저장"}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
