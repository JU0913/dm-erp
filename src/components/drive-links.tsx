import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { PcOpen } from '@/components/pc-open';
import { secondaryButton } from '@/components/ui/styles';
import type { Spot } from '@/lib/drive-links';
import { createClient } from '@/lib/supabase/server';

/** 그 화면에서 쓰는 파일을 여는 단추. C드라이브 위치가 있으면 그 파일을, 없으면 구글드라이브를 연다. 관리자만 보인다(RLS). */
export async function DriveLinks({ spot, manage = true }: { spot: Spot; manage?: boolean }) {
  const { data } = await (await createClient()).from('drive_links').select('id, name, url, path').eq('spot', spot).is('deleted_at', null).order('created_at');
  if (!data?.length) return manage ? <Link href="/hr/links" className={secondaryButton}>파일 연결</Link> : null;
  return data.map((l) => l.path ? <PcOpen key={l.id} id={l.id} name={l.name} className={secondaryButton} /> : <a key={l.id} href={l.url!} target="_blank" rel="noreferrer" title="구글드라이브에서 열기" className={secondaryButton}><ExternalLink aria-hidden className="size-4" />{l.name}</a>);
}
