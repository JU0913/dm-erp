import { expect, it } from 'vitest';
import { POSTING_ITEMS } from '@/config/postings';
import { REGISTERS } from '@/config/registers';
import { SITES } from '@/config/sites';

it('바로가기는 https인 공식 사이트이고 있는 메뉴에만 붙는다', () => {
  const links = [...Object.values(SITES).flat().map((s) => s.href), ...POSTING_ITEMS.flatMap((i) => [...(i.links ?? []).map((l) => l.href), ...(i.lawHref ? [i.lawHref] : [])])].filter((h) => !h.startsWith('/'));
  for (const href of links) expect(new URL(href).protocol === 'https:' && /(^|\.)(go|or|gov)\.kr$/.test(new URL(href).hostname), href).toBe(true);
  for (const key of Object.keys(SITES)) expect(key in REGISTERS || ['accidents', 'corp-papers'].includes(key), key).toBe(true);
  for (const i of POSTING_ITEMS.filter((x) => x.need === 'must')) expect(i.links?.length, i.label).toBeTruthy();
});
