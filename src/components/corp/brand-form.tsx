"use client";

import { useActionState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { addBrandAsset } from "@/lib/actions/corp";
import { useFormToast } from "./form-bits";

export function BrandForm({ today, color }: { today: string; color: string }) {
  const [state, action, pending] = useActionState(addBrandAsset, null);
  const form = useRef<HTMLFormElement>(null);
  useFormToast(state, () => form.current?.reset());
  return (
    <form ref={form} action={action} className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor="b-eff">시행일 *</Label>
        <Input id="b-eff" name="effective_from" type="date" defaultValue={today} required />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="b-color">브랜드 색</Label>
        <Input id="b-color" name="primary_color" type="color" defaultValue={color} className="h-10 w-20 p-1" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="b-logo">로고 이미지</Label>
        <Input id="b-logo" name="logo" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="py-1.5" />
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" name="remove_logo" /> 로고 없이</label>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="b-seal">법인 직인 이미지</Label>
        <Input id="b-seal" name="seal" type="file" accept="image/png,image/jpeg,image/svg+xml,image/webp" className="py-1.5" />
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><input type="checkbox" name="remove_seal" /> 직인 없이</label>
      </div>
      <div className="space-y-1.5 sm:col-span-2">
        <Label htmlFor="b-note">메모</Label>
        <Input id="b-note" name="note" />
      </div>
      <p className="text-xs text-muted-foreground sm:col-span-2">비워 둔 이미지는 지금 쓰는 것을 이어받습니다. 직인은 투명 배경 PNG를 권장합니다.</p>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending ? "올리는 중…" : "새 시행일로 등록"}</Button>
      </div>
    </form>
  );
}
