import { describe, expect, it } from 'vitest';
import { describeChange } from '@/lib/audit';
import { compare, defaultMonth, fitSize, readInput, readPaste, rowText, sheets, sortVehicles, type Request, type Vehicle } from '@/lib/parking';

const car = (n: number, extra: Partial<Vehicle> = {}): Vehicle => ({ id: `00000000-0000-0000-0000-00000000000${n}`, no: `12가345${n}`, type: '회사 차량', driver: '홍가상', unit: 'B1호', model: '가상차', mobile: '', ...extra });
const request = (extra: Partial<Request> = {}): Request => ({ kind: 'none', date: '', columns: ['driver', 'shop', 'unit', 'model', 'phone', 'mobile'], firstOnly: false, vehicles: [], email: 'a@example.test', shop: '가상공업사', phone: '02-000-0000', mobile: '010-0000-0000', belong: '', applicant: '', ...extra });

describe('주차증 신청서', () => {
  it('4대씩 나누고, 고른 차가 없으면 빈 종이 한 장', () => {
    expect(sheets(Array.from({ length: 9 }, (_, i) => car(i))).map((p) => p.length)).toEqual([4, 4, 1]);
    expect(sheets([])).toEqual([[]]);
  });
  it('고른 칸만 찍고, 공통 내용은 첫 줄에만 적을 수 있다', () => {
    expect(rowText(request(), car(1), 1)).toEqual({ no: '12가3451', driver: '홍가상', shop: '가상공업사', unit: 'B1호', model: '가상차', phone: '02-000-0000', mobile: '010-0000-0000' });
    expect(rowText(request({ firstOnly: true }), car(1), 1)).toMatchObject({ shop: '', phone: '', mobile: '', driver: '홍가상' });
    expect(rowText(request({ firstOnly: true }), car(1, { mobile: '010-1111-1111' }), 1).mobile).toBe('010-1111-1111');
    expect(rowText(request({ columns: ['model'] }), car(1), 0)).toMatchObject({ no: '12가3451', model: '가상차', driver: '', shop: '' });
  });
  it('20일부터는 다음 달 신청서가 나온다', () => {
    expect([defaultMonth('2026-12-19'), defaultMonth('2026-12-28'), defaultMonth('2027-01-31')]).toEqual(['2026-12', '2027-01', '2027-02']);
  });
  it('긴 글자는 칸에 맞게 줄인다', () => {
    expect(fitSize('소나타', 23, 4.4)).toBe(4.4);
    const long = '아주긴이름의가상자동차';
    expect(fitSize(long, 23, 4.4) * long.length).toBeLessThanOrEqual(23);
  });
  it('붙여 넣은 목록을 읽고, 차량번호가 이상한 줄을 알려준다', () => {
    const { vehicles, bad } = readPaste('구분|차량번호|운전자|호수|차종|휴대폰번호\n법인 | 12가 3456 | 홍가상 | B1호 | 소나타 |\n\n직원차\t123나4567\t김가상\nㅋ | 12가3456\n | 잘못된번호');
    expect(vehicles).toEqual([{ type: '회사 차량', no: '12가3456', driver: '홍가상', unit: 'B1호', model: '소나타', mobile: '' }, { type: '직원 차량', no: '123나4567', driver: '김가상', unit: '', model: '', mobile: '' }]);
    expect(bad).toEqual([5, 6]);
  });
  it('저장할 값을 확인한다', () => {
    expect(readInput({ date: '2027-13-01' })).toHaveProperty('error');
    expect(readInput({ shop: 'ㄱ'.repeat(61) })).toHaveProperty('error');
    expect(readInput({ kind: 'toString', columns: ['model', 'x'], ids: [car(1).id, car(1).id, 'x'] })).toMatchObject({ kind: 'none', columns: ['model'], ids: [car(1).id] });
  });
  it('회사 차량이 먼저 나오고, 지난달과 달라진 차를 알려준다', () => {
    const row = (type: string | null, created_at: string) => ({ data: { type }, created_at });
    expect(sortVehicles([row(null, '1'), row('직원 차량', '2'), row('회사 차량', '4'), row('회사 차량', '3')]).map((r) => r.created_at)).toEqual(['3', '4', '2', '1']);
    expect(compare([car(1), car(2)], [car(2), car(3)])).toEqual({ added: ['12가3453'], removed: ['12가3451'] });
  });
  it('변경 기록에는 차량번호만 적는다', () => {
    expect(describeChange({ request: request({ vehicles: [car(1)] }) }, { request: request({ vehicles: [car(1), car(2)] }) })).toEqual(['신청 차량: 12가3451 → 12가3451, 12가3452']);
  });
});
