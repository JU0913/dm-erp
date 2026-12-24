import { describe, expect, it } from 'vitest';
import { allMenuItems } from '@/config/menu';
import { screenHits } from '@/config/search';
import { likePattern, matchHits } from '@/lib/search';

const find = (query: string, role: 'admin' | 'staff' = 'admin') => matchHits(screenHits(role), query, 6).map((h) => h.label);

describe('화면 찾기', () => {
  it('이름이 같은 화면을 먼저, 관련 낱말로도 찾는다', () => {
    expect(find('연차')[0]).toBe('근태·연차·휴가');
    expect(find('연차')).toContain('남은 연차');
    expect(find('월차')).toEqual(expect.arrayContaining(['근태·연차·휴가', '남은 연차']));
    expect(find('사업자번호')).toContain('법인정보');
    expect(find('직 원 명부')).toContain('직원명부·인사정보');
    expect(find('누유')).toEqual([]);
    expect(find('활성탄')).toContain('필터·활성탄 교체');
    expect(find('없는낱말')).toEqual([]);
    expect(find('  ')).toEqual([]);
  });
  it('권한이 없는 화면은 나오지 않는다', () => {
    expect(find('변경 기록')).toContain('변경 기록');
    expect(find('변경 기록', 'staff')).not.toContain('변경 기록');
    expect(find('할 일', 'staff')).toEqual([]);
  });
  it('모든 메뉴를 찾을 수 있다', () => {
    const hrefs = screenHits('admin').map((h) => h.href);
    for (const item of allMenuItems) expect(hrefs).toContain(item.href);
  });
});

it('띄어 쓴 낱말이 모두 있어야 한다', () => {
  const hits = ['가상일', '가상일 남은 연차', '가상이 남은 연차'].map((label) => ({ kind: '직원' as const, label, href: label }));
  expect(matchHits(hits, '가상일 연차', 6).map((h) => h.label)).toEqual(['가상일 남은 연차']);
  expect(matchHits(hits, '가상일', 6).map((h) => h.label)).toEqual(['가상일', '가상일 남은 연차']);
});
it('LIKE의 특수 글자는 글자 그대로 찾는다', () => {
  expect(likePattern('100%_\\')).toBe('%100\\%\\_\\\\%');
});
