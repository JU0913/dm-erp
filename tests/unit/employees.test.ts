import { describe, expect, it } from 'vitest';
import { cellText, filterEmployees, readSheetRows, type EmployeeOption } from '@/lib/employees';

describe('직원 엑셀 읽기', () => {
  it('제목 순서와 날짜 표기가 달라도 읽는다', () => {
    const { rows, errors } = readSheetRows([['입사일', '이 름', '부서', '메모'], [new Date('2020-03-02T00:00:00Z'), ' 가상갑 ', '도장부', '무시'], ['2021.4.5', '가상을', null], [null, null, null]]);
    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.name, r.hired_on, r.department])).toEqual([['가상갑', '2020-03-02', '도장부'], ['가상을', '2021-04-05', null]]);
    for (const text of ['2020-3-2', '2020/03/02', '20200302', '2020년 3월 2일']) expect(cellText(text, true)).toBe('2020-03-02');
  });
  it('문제가 있으면 줄 번호와 함께 모두 알려준다', () => {
    const { errors } = readSheetRows([['이름', '입사일', '비고'], ['', '2020-01-01', ''], ['가상갑', '언젠가', ''], ['가상을', '2020-01-01', '900101-1234567'], ['가상병', '2020-01-01', ''], ['가상병', '2020-01-01', '']]);
    expect(errors).toHaveLength(4);
    expect(errors[0]).toMatch(/^2번째 줄: 이름/);
    expect(errors[2]).toMatch(/주민등록번호/);
    expect(errors[3]).toMatch(/6번째 줄.*두 번/);
  });
  it('근무 구분은 정해진 말만 받는다', () => {
    const read = (kind: string) => readSheetRows([['이름', '입사일', '근무 구분'], ['가상', '2020-01-01', kind]]);
    expect(read('현장직').rows[0].work_kind).toBe('현장직');
    expect(read('').errors).toEqual([]);
    expect(read('현장').errors[0]).toMatch(/현장직, 사무직, 대표/);
  });
  it('주민등록번호·급여·계좌 열은 받지 않는다', () => {
    for (const title of ['주민등록번호', '주민 번호', '급여', '계좌번호']) expect(readSheetRows([['이름', '입사일', title], ['가상', '2020-01-01', '1']]).errors[0]).toMatch(/받지 않습니다/);
    expect(readSheetRows([['성함']]).errors[0]).toMatch(/제목이 필요/);
  });
});

it('재직자만 고르거나 퇴직자도 함께 고른다', () => {
  const option = (name: string, left_on: string | null) => ({ id: name, name, left_on }) as EmployeeOption;
  const all = [option('가상 갑', null), option('가상을', '2026-01-31')];
  expect(filterEmployees(all, 'active', '2026-02-01', '가상').map((e) => e.name)).toEqual(['가상 갑']);
  expect(filterEmployees(all, 'active', '2026-01-31', '')).toHaveLength(2);
  expect(filterEmployees(all, 'all', '2026-02-01', '상을').map((e) => e.name)).toEqual(['가상을']);
});
