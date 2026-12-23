// 정관 등 법인서류 파일.
export const CORP_PAPERS = [
  { key: 'articles', label: '정관', date: '시행한 날(만들거나 고친 날)' },
  { key: 'business', label: '사업자등록증', date: '발급받은 날' },
  { key: 'registry', label: '법인등기부등본', date: '발급받은 날' },
  { key: 'repair', label: '자동차정비업 등록증', date: '발급받은 날' },
] as const;
export type CorpPaper = { id: string; kind: string; dated_on: string; note: string; file_id: string; files: { mime: string; size: number; storage_path: string } | null };
export const CORP_PAPER_COLUMNS = 'id, kind, dated_on, note, file_id, files(mime, size, storage_path)';
export const MAX_PAPER_BYTES = 20 * 1024 * 1024;
export const findCorpPaper = (key: unknown) => CORP_PAPERS.find((k) => k.key === key);
export const isPdf = (bytes: Uint8Array) => new TextDecoder().decode(bytes.subarray(0, 5)) === '%PDF-';
