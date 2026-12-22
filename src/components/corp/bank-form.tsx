"use client";

import { useActionState, useRef } from "react";
import { Button } from "@/components/ui/button";
import { Input, Label } from "@/components/ui/input";
import { addBankAccount } from "@/lib/actions/corp";
import { useFormToast } from "./form-bits";

export function BankForm({ today }: { today: string }) {
  const [state, action, pending] = useActionState(addBankAccount, null);
  const form = useRef<HTMLFormElement>(null);
  useFormToast(state, () => form.current?.reset());
  return (
    <form ref={form} action={action} className="grid gap-3 sm:grid-cols-2">
      <div className="space-y-1.5"><Label htmlFor="k-purpose">용도 *</Label><Input id="k-purpose" name="purpose" defaultValue="대금수령" required /></div>
      <div className="space-y-1.5"><Label htmlFor="k-eff">시행일 *</Label><Input id="k-eff" name="effective_from" type="date" defaultValue={today} required /></div>
      <div className="space-y-1.5"><Label htmlFor="k-bank">은행 *</Label><Input id="k-bank" name="bank_name" required /></div>
      <div className="space-y-1.5"><Label htmlFor="k-no">계좌번호 *</Label><Input id="k-no" name="account_no" inputMode="numeric" required /></div>
      <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="k-holder">예금주 *</Label><Input id="k-holder" name="holder" required /></div>
      <div className="sm:col-span-2"><Button type="submit" disabled={pending}>등록</Button></div>
    </form>
  );
}
