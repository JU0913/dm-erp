import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export const SITE_COOKIE = "dm_site";

export interface Site {
  id: string;
  name: string;
  kind: string;
  address: string | null;
  address_detail: string | null;
  phone: string | null;
  status: "이전" | "운영" | "예정";
  opened_on: string | null;
  closed_on: string | null;
  note: string | null;
  sort: number;
}

export const listSites = cache(async (): Promise<Site[]> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("sites")
    .select("id, name, kind, address, address_detail, phone, status, opened_on, closed_on, note, sort")
    .is("deleted_at", null)
    .order("sort");
  if (error) throw error;
  return (data ?? []) as Site[];
});

/** 상단에서 고른 사업장. 없으면 첫 '운영' 사업장. 새 기록의 기본 site_id 가 된다. */
export const getSelectedSite = cache(async (): Promise<Site | null> => {
  const sites = await listSites();
  const chosen = (await cookies()).get(SITE_COOKIE)?.value;
  return sites.find((s) => s.id === chosen) ?? sites.find((s) => s.status === "운영") ?? sites[0] ?? null;
});
