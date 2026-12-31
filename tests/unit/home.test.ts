import { expect, it } from 'vitest';
import { VIEWS } from '@/config/views';
import { REGISTERS } from '@/config/registers';
import { shortDay } from '@/lib/dates';
import { guess, isQuick, openHref } from '@/lib/quick';

it('짧은 날짜', () => { expect([shortDay('2026-12-31'), shortDay('2027-01-04')]).toEqual(['12.31 (목)', '1.4 (월)']); });
it('외부기관에 맡긴 일은 요청 목록으로 간다', () => {
  for (const t of ['세무사 원천세 자료 요청', '노무사 취업규칙 문의', '점검업체 회신 확인']) expect(guess(t)?.menu, t).toBe('requests');
  expect(guess('12월 원천세 납부')?.menu).toBe('taxes');
  expect(isQuick('requests')).toBe(false); // 기관 이름을 꼭 적는다
  expect(openHref('requests', '세무사 문의', '2027-01-05')).toMatch(/^\/work\/requests\?new=&title=/);
  expect(VIEWS.requests.kind).toBe('board');
  expect(REGISTERS.requests.fields.find((f) => f.key === 'fee')?.options).toContain('확인 필요');
});
