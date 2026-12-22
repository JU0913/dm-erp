import { describe, expect, it } from 'vitest';
import { isDate, isValidBizNo, readCompany, readFields, SITE_FIELDS } from '@/lib/company';
import { pickEffective, todayInSeoul, versionState } from '@/lib/effective';
import { detectImage } from '@/lib/image';

const rows = [{ effective_from: '2027-03-01' }, { effective_from: '2011-01-01' }, { effective_from: '2026-06-01' }];

describe('시행일 선택', () => {
  it.each([
    ['2010-12-31', undefined], ['2011-01-01', '2011-01-01'], ['2026-05-31', '2011-01-01'],
    ['2027-02-28', '2026-06-01'], ['2027-03-01', '2027-03-01'],
  ])('%s에는 %s 시행분이 유효하다', (on, expected) => {
    expect(pickEffective(rows, on)?.effective_from).toBe(expected);
  });
  it('종료일 당일까지 유효하다', () => {
    const ended = [{ effective_from: '2026-01-01', ended_on: '2026-06-30' }];
    expect(pickEffective(ended, '2026-06-30')).toBe(ended[0]);
    expect(pickEffective(ended, '2026-07-01')).toBeUndefined();
  });
  it('현재·예정·지난을 구분한다', () => {
    expect(rows.map((r) => versionState(r, rows, '2026-12-22'))).toEqual(['예정', '지난', '현재']);
  });
  it('오늘 날짜는 서울 기준이다', () => {
    expect(todayInSeoul(new Date('2026-12-21T15:00:00Z'))).toBe('2026-12-22');
  });
});

describe('입력 확인', () => {
  const form = (values: Record<string, string>) => {
    const data = new FormData();
    Object.entries(values).forEach(([k, v]) => data.set(k, v));
    return data;
  };
  it('사업자등록번호의 틀린 숫자를 잡아낸다', () => {
    expect(isValidBizNo('123-45-67891')).toBe(true);
    expect(isValidBizNo('123-45-67890')).toBe(false);
    expect(readCompany(form({ legal_name: '가상', biz_no: '1234567890' })).error).toMatch(/사업자등록번호/);
  });
  it('번호 형식과 금액을 정리한다', () => {
    expect(readCompany(form({ legal_name: '가상', biz_no: '1234567891', corp_reg_no: '1101110000000', capital: '50,000,000' })).values)
      .toMatchObject({ biz_no: '123-45-67891', corp_reg_no: '110111-0000000', capital: 50000000 });
  });
  it('필수값과 없는 날짜를 거른다', () => {
    expect(readFields(form({ status: '운영' }), SITE_FIELDS).error).toMatch(/이름/);
    expect(isDate('2026-02-30')).toBe(false);
  });
  it('이미지가 아닌 파일을 거른다', () => {
    expect(detectImage(new TextEncoder().encode('<svg onload="x">'))).toBeNull();
    expect(detectImage(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))?.mime).toBe('image/jpeg');
  });
});
