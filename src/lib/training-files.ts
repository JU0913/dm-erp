// 교육에 붙이는 파일의 형식. 확장자를 믿지 않고 파일 앞부분을 본다.
import type { FileKind } from '@/config/training-docs';
import { isPdf } from '@/lib/corp-papers';
import { detectImage } from '@/lib/image';

/** 로컬 저장소의 한 파일 한도(supabase/config.jsonc)와 같다. */
export const MAX_TRAINING_BYTES = 50 * 1024 * 1024;
export const ACCEPT: Record<'photo' | 'material', string> = { photo: '.jpg,.jpeg,.png,.webp', material: '.pdf,.jpg,.jpeg,.png,.webp,.pptx,.ppt,.docx,.doc,.xlsx,.xls,.hwp,.hwpx,.mp4,.zip' };
const ZIP = 'application/zip';
const OLE = 'application/x-ole-storage';
const BY_EXT: Record<string, string> = {
  pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', mp4: 'video/mp4',
  pptx: ZIP, docx: ZIP, xlsx: ZIP, hwpx: ZIP, zip: ZIP, ppt: OLE, doc: OLE, xls: OLE, hwp: OLE,
};
export const extOf = (name: string) => name.toLowerCase().match(/\.([a-z0-9]{2,4})$/)?.[1] ?? '';
export const mimeOf = (name: string): string | undefined => BY_EXT[extOf(name)];
/** 파일 앞부분으로 본 형식. */
export function detectFile(bytes: Uint8Array): string | undefined {
  if (isPdf(bytes)) return 'application/pdf';
  const image = detectImage(bytes);
  if (image) return image.mime;
  const starts = (...signature: number[]) => signature.every((b, i) => bytes[i] === b);
  if (starts(0x50, 0x4b, 0x03, 0x04)) return ZIP;
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) return OLE;
  return new TextDecoder().decode(bytes.subarray(4, 8)) === 'ftyp' ? 'video/mp4' : undefined;
}
/** 그 자리에 올릴 수 있는 파일인지. 문제가 있으면 알려줄 말을 준다. */
export function checkFile(kind: FileKind, name: string, size: number): string | undefined {
  const mime = mimeOf(name);
  if (!size) return '빈 파일입니다.';
  if (size > MAX_TRAINING_BYTES) return '파일 하나는 50MB까지 올릴 수 있습니다. 동영상은 짧게 나누거나 화질을 낮춰 주세요.';
  if (kind === '사진') return mime?.startsWith('image/') ? undefined : '사진은 JPG, PNG, WebP만 올릴 수 있습니다. 아이폰 사진(HEIC)은 JPG로 바꿔 주세요.';
  if (kind !== '교육자료') return mime?.startsWith('image/') || mime === 'application/pdf' ? undefined : 'PDF나 사진만 올릴 수 있습니다.';
  return mime ? undefined : '올릴 수 없는 형식입니다. PDF, 사진, 파워포인트, 워드, 엑셀, 한글, MP4, ZIP을 올려 주세요.';
}
/** 화면에서 바로 열 수 있는 형식. 나머지는 내려받는다. */
export const opensInline = (mime: string) => mime === 'application/pdf' || mime.startsWith('image/') || mime === 'video/mp4';
export const sizeText = (bytes: number) => (bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))}KB` : `${(bytes / 1024 / 1024).toFixed(1)}MB`);
export type TrainingFile = { id: string; course_id: string; session_id: string | null; kind: FileKind; name: string; created_at: string; files: { mime: string; size: number; storage_path: string } | null };
