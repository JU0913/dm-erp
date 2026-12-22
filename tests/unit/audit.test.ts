import { describe, expect, it } from 'vitest';
import { allMenuItems, settingsGroup, visibleItems } from '@/config/menu';
import { describeChange } from '@/lib/audit';

describe('describeChange', () => {
  it('바뀐 항목만 한글로 보여준다', () => {
    const before = { id: '1', email: 'a@example.test', role: 'staff', deleted_at: null, updated_at: 'x' };
    expect(describeChange(before, { ...before, role: 'admin', deleted_at: '2026-12-22', updated_at: 'y' })).toEqual([
      '역할: 직원 → 대표/관리자',
      '사용 중지·취소: 아니요 → 예',
    ]);
  });
  it('등록할 때 빈 항목은 빼고 보여준다', () => {
    expect(describeChange(null, { email: 'a@example.test', display_name: '', deleted_at: null })).toEqual(['이메일: a@example.test']);
  });
  it('한꺼번에 저장한 연차 기록은 앞의 몇 건과 나머지 개수를 보여준다', () => {
    const changes = Array.from({ length: 7 }, (_, i) => ({ name: '가상직원', work_date: `2027-01-0${i + 1}`, from: null, to: '조' }));
    const lines = describeChange(null, { changes });
    expect(lines[0]).toBe('가상직원 2027-01-01: 출근 → 조');
    expect(lines.slice(5)).toEqual(['외 2건']);
  });
});

describe('메뉴', () => {
  it('주소가 겹치지 않는다', () => {
    expect(new Set(allMenuItems.map((m) => m.href)).size).toBe(allMenuItems.length);
  });
  it('설정은 관리자에게만 보인다', () => {
    expect(visibleItems(settingsGroup.items, 'admin')).toHaveLength(2);
    expect(visibleItems(settingsGroup.items, 'staff')).toHaveLength(0);
  });
});
