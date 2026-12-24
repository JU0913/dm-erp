// 가릴 네모의 계산. 위치는 쪽의 너비와 높이를 1로 본 비율이라 어떤 크기로 그려도 같은 자리다.
import { residentNos } from '@/lib/doc-engine/input';

export type Box = { x: number; y: number; w: number; h: number };
/** PDF에서 읽은 글자 조각. x, y는 왼쪽 위 기준이다. */
export type Piece = { text: string; x: number; y: number; w: number; h: number };

const clamp = (n: number) => Math.min(1, Math.max(0, n));
/** 끌기 시작한 곳과 끝난 곳으로 네모를 만든다. 실수로 누른 아주 작은 것은 버린다. */
export function toBox(a: { x: number; y: number }, b: { x: number; y: number }): Box | null {
  const [x1, x2] = [clamp(Math.min(a.x, b.x)), clamp(Math.max(a.x, b.x))];
  const [y1, y2] = [clamp(Math.min(a.y, b.y)), clamp(Math.max(a.y, b.y))];
  return x2 - x1 < 0.005 || y2 - y1 < 0.003 ? null : { x: x1, y: y1, w: x2 - x1, h: y2 - y1 };
}

/** 한글은 숫자보다 두 배쯤 넓다. 조각 안에서 글자의 자리를 어림할 때 쓴다. */
const width = (char: string) => (char.charCodeAt(0) > 0x2e7f ? 2 : 1);

/** 글자로 된 PDF에서 주민등록번호의 뒷자리를 찾는다. 자리는 어림이라 조금 넉넉하게 잡는다. */
export function findResidentNos(pieces: Piece[], page: { width: number; height: number }): Box[] {
  let text = '';
  const from: { piece: Piece; index: number }[] = [];
  pieces.forEach((piece, i) => {
    const before = pieces[i - 1];
    if (before) {
      // 줄이 바뀌면 끊고, 같은 줄에서 떨어져 있으면 빈칸으로 본다.
      const gap = Math.abs(before.y - piece.y) > Math.max(before.h, piece.h) / 2 ? '|' : piece.x - (before.x + before.w) > piece.h / 4 ? ' ' : '';
      for (const c of gap) { text += c; from.push({ piece: before, index: before.text.length }); }
    }
    [...piece.text].forEach((c, index) => { text += c.length === 1 ? c : '?'; from.push({ piece, index }); });
  });
  return residentNos(text).flatMap(({ index, length }) => {
    const parts = new Map<Piece, [number, number]>();
    for (const { piece, index: at } of from.slice(index + length - 7, index + length)) {
      const [low, high] = parts.get(piece) ?? [at, at];
      parts.set(piece, [Math.min(low, at), Math.max(high, at)]);
    }
    return [...parts].map(([piece, [low, high]]) => {
      const chars = [...piece.text];
      const sum = (list: string[]) => list.reduce((n, c) => n + width(c), 0);
      const unit = piece.w / Math.max(1, sum(chars));
      const x1 = piece.x + unit * (sum(chars.slice(0, low)) - 0.6);
      const x2 = piece.x + unit * (sum(chars.slice(0, high + 1)) + 0.8);
      const pad = piece.h * 0.2;
      return { x: clamp(x1 / page.width), y: clamp((piece.y - pad) / page.height), w: clamp(x2 / page.width) - clamp(x1 / page.width), h: (piece.h + pad * 2) / page.height };
    });
  });
}
