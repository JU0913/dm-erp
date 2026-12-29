import { pcPath } from '@/lib/pc-files';

// 개인정보가 든 서류는 ERP에 넣지 않고 이 PC의 C드라이브(없으면 구글드라이브) 파일로 바로 간다.
export const SPOTS = { contract: '근로계약', roster: '직원명부', people: '개인별 서류', pay: '급여', leave: '연차·근태', other: '그 밖의 서류' } as const;
export type Spot = keyof typeof SPOTS;
export type DriveLink = { id: string; spot: Spot; name: string; url: string | null; path: string | null };
export const isSpot = (v: unknown): v is Spot => typeof v === 'string' && Object.hasOwn(SPOTS, v);
export function driveUrl(value: string): string | undefined {
  try {
    const url = new URL(value.trim());
    return url.protocol === 'https:' && ['drive.google.com', 'docs.google.com'].includes(url.hostname) && !url.username && url.href.length <= 500 ? url.href : undefined;
  } catch { return undefined; }
}
/** 한 줄에 '보이는 곳 | 이름 | C드라이브 위치나 드라이브 주소'. */
export function readLines(text: string): { links: Omit<DriveLink, 'id'>[]; bad: number[] } {
  const links: Omit<DriveLink, 'id'>[] = [];
  const bad: number[] = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const [where, name, address] = line.split('|').map((s) => s.trim());
    const spot = (Object.keys(SPOTS) as Spot[]).find((k) => SPOTS[k] === where);
    const [path, url] = [pcPath(address ?? '') ?? null, driveUrl(address ?? '') ?? null];
    if (spot && name && name.length <= 100 && (path || url)) links.push({ spot, name, url, path }); else bad.push(i + 1);
  });
  return { links, bad };
}
