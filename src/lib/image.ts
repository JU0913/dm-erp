export const MAX_IMAGE_BYTES = 2 * 1024 * 1024;

/** 확장자나 브라우저가 알려준 형식 대신 파일 앞부분을 보고 이미지 종류를 판단한다. */
export function detectImage(bytes: Uint8Array): { mime: string; ext: string } | null {
  const starts = (signature: number[], offset = 0) => signature.every((b, i) => bytes[offset + i] === b);
  if (starts([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mime: 'image/png', ext: 'png' };
  if (starts([0xff, 0xd8, 0xff])) return { mime: 'image/jpeg', ext: 'jpg' };
  if (starts([0x52, 0x49, 0x46, 0x46]) && starts([0x57, 0x45, 0x42, 0x50], 8)) return { mime: 'image/webp', ext: 'webp' };
  return null;
}
