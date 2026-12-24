import { describe, expect, it } from 'vitest';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { findResidentNos, toBox, type Piece } from '@/lib/mask/boxes';

const PAGE = { width: 600, height: 800 };
const piece = (text: string, x: number, y = 100): Piece => ({ text, x, y, w: [...text].reduce((n, c) => n + (c > '\u2e7f' ? 10 : 5), 0), h: 10 });

describe('주민등록번호 찾기', () => {
  it('뒷자리만 덮고 앞의 이름과 생년월일은 남긴다', () => {
    const [box] = findResidentNos([piece('홍길동 800101-1234567 귀하', 50)], PAGE); // 뒷자리는 x=120~155
    expect(box.x * 600).toBeGreaterThan(112);
    expect(box.x * 600).toBeLessThanOrEqual(120);
    expect((box.x + box.w) * 600).toBeGreaterThanOrEqual(155);
    expect((box.x + box.w) * 600).toBeLessThan(162);
    expect([box.y * 800 <= 100, (box.y + box.h) * 800 >= 110]).toEqual([true, true]);
  });
  it('글자가 조각나 있어도 찾고, 줄이 다르거나 법인등록번호면 찾지 않는다', () => {
    expect(findResidentNos([piece('800101', 50), piece('-', 80), piece('1234', 85), piece('567', 105)], PAGE)).toHaveLength(2);
    expect(findResidentNos([piece('800101', 50, 100), piece('1234567', 50, 130)], PAGE)).toEqual([]);
    expect(findResidentNos([piece('110111-1234567', 50)], PAGE)).toEqual([]);
    expect([hasResidentNo('800101-1234567'), hasResidentNo('800101-*******')]).toEqual([true, false]);
  });
});
it('네모는 어느 쪽으로 끌어도 같고, 종이를 벗어나지 않으며, 실수로 누른 것은 버린다', () => {
  expect(toBox({ x: 0.5, y: 0.5 }, { x: 0.25, y: 0.25 })).toEqual({ x: 0.25, y: 0.25, w: 0.25, h: 0.25 });
  expect(toBox({ x: 0.5, y: 0.5 }, { x: 2, y: -1 })).toEqual({ x: 0.5, y: 0, w: 0.5, h: 0.5 });
  expect(toBox({ x: 0.5, y: 0.5 }, { x: 0.501, y: 0.6 })).toBeNull();
});
