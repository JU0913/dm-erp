"use client";

import { useTransition } from "react";
import { selectSite } from "@/lib/actions/session";

export function SiteSelect({ sites, value }: { sites: { id: string; name: string; status: string }[]; value: string }) {
  const [pending, start] = useTransition();
  return (
    <select
      aria-label="사업장 선택"
      className="h-9 max-w-[9.5rem] cursor-pointer truncate rounded-r-xl bg-transparent pr-2 text-sm outline-none sm:max-w-none"
      value={value}
      disabled={pending}
      onChange={(e) => start(() => selectSite(e.target.value))}
    >
      {sites.map((s) => (
        <option key={s.id} value={s.id}>
          {s.name}
          {s.status !== "운영" ? ` (${s.status})` : ""}
        </option>
      ))}
    </select>
  );
}
