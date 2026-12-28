// 정관 등 법인서류 파일.
export const CORP_PAPERS = [
  { key: 'articles', label: '정관', date: '시행한 날(만들거나 고친 날)' },
  { key: 'business', label: '사업자등록증', date: '발급받은 날' },
  { key: 'registry', label: '법인등기부등본', date: '발급받은 날' },
  { key: 'repair', label: '자동차정비업 등록증', date: '발급받은 날' },
] as const;
/** 통장사본은 은행마다 하나씩 두고 따로 된 화면에서 본다. */
export const BANKBOOK = { key: 'bankbook', label: '통장사본', date: '발급·출력한 날' } as const;
export const BANKS = ['국민은행', '우리은행', 'IBK기업은행', 'SC제일은행', '신한은행', '하나은행', 'NH농협은행', '카카오뱅크', '새마을금고', '우체국', '신협', '수협은행'];
/** 은행마다 가장 최근 것. */
export function latestBooks<T extends Pick<CorpPaper, 'bank'>>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((r) => !seen.has(r.bank) && Boolean(seen.add(r.bank))).sort((a, b) => a.bank.localeCompare(b.bank, 'ko'));
}
export type CorpPaper = { id: string; kind: string; bank: string; dated_on: string; note: string; file_id: string; files: { mime: string; size: number; storage_path: string } | null };
export const CORP_PAPER_COLUMNS = 'id, kind, bank, dated_on, note, file_id, files(mime, size, storage_path)';
export const MAX_PAPER_BYTES = 20 * 1024 * 1024;
export const findCorpPaper = (key: unknown) => [...CORP_PAPERS, BANKBOOK].find((k) => k.key === key);
export const isPdf = (bytes: Uint8Array) => new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';
