import { describe, expect, it } from 'vitest';
import { canFinish, canMake, fillData, findAmount, findDay, matchTargets, readText, type Target } from '@/lib/intake';
import { nextTax, taxData, taxDue, taxPeriod, taxType } from '@/lib/taxes';

const TODAY = '2026-12-31';
describe('세금 이름만 적어도', () => {
  it('종류와 귀속 기간을 알아낸다', () => {
    expect(taxData('12월분 원천세 납부', TODAY)).toEqual({ type: '원천세', period: '2026년 12월분', amount: null });
    expect(taxData('2기 확정 부가세 신고', '2027-01-05')).toMatchObject({ type: '부가가치세', period: '2026년 2기 확정' });
    expect(taxType('지방소득세 특별징수분')).toBe('지방소득세');
    expect(taxType('자동차세')).toBe('기타');
    expect(taxType('회의')).toBeUndefined();
    expect(taxPeriod('12월분', '2027-01-04')?.month).toBe('2026-12');
    expect(taxPeriod('1월분', '2027-01-04')?.month).toBe('2027-01');
    expect(taxPeriod('2025년 3월', TODAY)?.label).toBe('2025년 3월분');
  });
  it('사업·퇴직소득세도 원천세다', () => { expect([taxType('사업소득세'), taxType('퇴직소득세'), taxType('종합소득세')]).toEqual(['원천세', '원천세', undefined]); });
  it('끝내면 만들 다음 달 업무', () => {
    expect(nextTax('2026년 12월분 원천세 납부', { type: '원천세', period: '2026년 12월분' }, TODAY)).toEqual({ title: '2027년 1월분 원천세 납부', period: '2027년 1월분', type: '원천세', due_on: '2027-02-10' });
    expect(nextTax('지방소득세 납부', { type: '지방소득세', period: '2027년 1월분' }, '2027-02-10')?.title).toBe('2027년 2월분 지방소득세 납부');
    expect(nextTax('2기 부가세', { type: '부가가치세', period: '2026년 2기' }, TODAY)).toBeUndefined();
    expect(nextTax('원천세', { type: '원천세' }, TODAY)).toBeUndefined();
  });
  it('원천세 기한은 다음 달 10일, 쉬는 날이면 다음 평일. 다른 세금은 채우지 않는다', () => {
    expect(taxDue('12월분 원천세 납부', TODAY)).toBe('2027-01-11'); // 1월 10일은 일요일
    expect(taxDue('12월분 원천세 납부', TODAY, ['2027-01-11'])).toBe('2027-01-12');
    expect(taxDue('1월분 지방소득세', '2027-01-20')).toBe('2027-02-10');
    expect(taxDue('원천세 납부', TODAY)).toBeUndefined();
    expect(taxDue('2기 부가세', TODAY)).toBeUndefined();
  });
});

// 실제로 글자 읽기 엔진이 낸 결과(가상 영수증). 띄어쓰기와 빠진 글자를 그대로 두었다.
const WONCHUN = '스\n국세 영수증서\n(납세자용)\n전자납부번호 0126-1201-4-99-00000000\n상호(법인명) 가상모터스 무서명 가상세무서\n세목명 근로소득세(원천분) 귀속연월 2026년 12월\n납부기한 2027-01-11 부일자 2026-12-31\n납부금액 1,234,560 원\n위 금액을 정히 영수합니다.';
const JIBANG = '지방세 납부확인서\n왁\n세목 지방소득세(특별징수)\n과세연월 2026년 12월\n납부할세액 123,450원\n수납일자 2026.12.31\n서울특별시 가상구청장';
const CARD = '신용카드 매출전표\n가맹점명: 가상철물\n거래일시: 2026-12-29 14:20\n품명: 볼트 외\n공급가액30,000\n부가세 3.000\n합계 33,000원';
describe('서류 읽기', () => {
  it('원천세 납부 영수증', () => {
    expect(readText(WONCHUN, 'IMG_0001.jpg', TODAY)).toMatchObject({ menu: 'taxes', type: '원천세', period: '2026년 12월분', amount: 1_234_560, on: '2026-12-31', done: true, title: '2026년 12월분 원천세 납부', kind: '원천세 납부 영수증', resident: false });
  });
  it('이름이 두루뭉술한 지방세는 서류 속 세목으로', () => {
    expect(readText(JIBANG, '2026-12_가상_지방세납부영수증.pdf', TODAY)).toMatchObject({ type: '지방소득세', period: '2026년 12월분', amount: 123_450, on: '2026-12-31', done: true });
    expect(readText('', '2026-12_가상_지방소득세_납부영수증.pdf', TODAY)).toMatchObject({ menu: 'taxes', type: '지방소득세', period: '2026년 12월분', done: true });
  });
  it('카드 전표의 부가세는 세금 업무가 아니다', () => { expect(readText(CARD, 'a.jpg', TODAY)).toMatchObject({ menu: 'expenses', amount: 33_000, on: '2026-12-29', done: true });
    expect(readText(CARD, '법인카드 영수증.jpg', TODAY).menu).toBe('expenses'); });
  it('고지서는 낸 것이 아니다', () => { expect(readText('지방세 고지서\n세목 지방소득세\n납부기한 2027-01-11\n납부금액 50,000원', 'a.pdf', TODAY)).toMatchObject({ menu: 'taxes', done: false, on: undefined, kind: '지방소득세 고지서·신고서' }); });
  it('직원 서류와 교육 서류는 그 화면으로 보낸다', () => {
    expect(readText('표준근로계약서', 'a.pdf', TODAY).elsewhere?.href).toBe('/hr/employees');
    expect(readText('교육 수료증', 'a.pdf', TODAY).elsewhere?.href).toBe('/training/sessions');
    expect(readText('사업자등록증', 'a.pdf', TODAY).elsewhere?.href).toBe('/corp/papers');
  });
  it('회사 차 번호가 있으면 법인차량 내역, 자동차세는 세금', () => {
    const cars = [{ id: 'car', plate: '12가 3456' }];
    expect(readText('정비명세서\n차량번호 12가3456\n엔진오일 교환\n합계 88,000원', 'a.jpg', TODAY, cars)).toMatchObject({ menu: 'car-care', car: 'car', type: '오일 교환', amount: 88_000, done: true });
    expect(readText('정비명세서\n차량번호 99나9999\n합계 88,000원', 'a.jpg', TODAY, cars).menu).not.toBe('car-care');
    expect(readText('지방세 납부확인서\n세목 자동차세\n차량번호 12가3456\n납부금액 50,000원', 'a.jpg', TODAY, cars).menu).toBe('taxes');
    expect(readText('자동차보험증권', 'a.pdf', TODAY)).toMatchObject({ menu: 'car-care', type: '보험 가입·갱신' });
    const plan = target('plan', { menu: 'car-care', title: '오일 교환 · 가상차', equipment_id: 'car', data: { type: '오일 교환' } });
    const reading = readText('차량번호 12가3456 엔진오일', 'a.jpg', TODAY, cars);
    expect(matchTargets(reading, 'a.jpg', [plan, { ...plan, id: 'other', equipment_id: 'x' }, { ...plan, id: 'old', status: '완료' }], TODAY).map((t) => t.id)).toEqual(['plan']);
  });
  it('파일 이름, 주민등록번호, 모르는 서류', () => {
    expect(readText('', '리프트 정기점검 결과.jpg', TODAY)).toMatchObject({ menu: 'inspections' });
    expect(readText('원천세 영수증 900101-1234567', 'a.jpg', TODAY).resident).toBe(true);
    const unknown = readText('ㅁㄴㅇㄹ', 'IMG_1.jpg', TODAY);
    expect([unknown.kind, unknown.menu]).toEqual(['', undefined]);
  });
  it('금액과 날짜', () => {
    expect(findAmount('공급가액 1,000,000 합계 1,100,000')).toBe(1_100_000);
    expect(findAmount('전화 02-123-4567')).toBeUndefined();
    expect(findDay('납부기한 2026-12-10 발행 2026-12-05', TODAY)).toBe('2026-12-05');
    expect(findDay('2027-05-01', TODAY)).toBeUndefined();
  });
});

const target = (id: string, more: Partial<Target>): Target => ({ id, menu: 'taxes', title: '', status: '예정', due_on: '2027-01-11', done_on: null, data: {}, equipment_id: null, files: 0, ...more });
describe('이을 업무 찾기', () => {
  const reading = readText(WONCHUN, 'a.jpg', TODAY);
  const list = [
    target('other', { title: '11월분 원천세 납부', data: { type: '원천세', period: '2026년 11월분' } }), target('local', { title: '12월분 지방소득세 납부', data: { type: '지방소득세', period: '2026년 12월분' } }),
    target('mine', { title: '12월분 원천세 납부', data: { type: '원천세', period: '2026년 12월분' } }), target('paid', { title: '12월분 원천세', status: '완료', done_on: '2026-12-30', data: { type: '원천세', period: '2026년 12월분' } }),
    target('spend', { menu: 'expenses', title: '원천세' }),
  ];
  it('같은 세금, 같은 달, 안 끝난 것을 고른다', () => { expect(matchTargets(reading, 'a.jpg', list, TODAY).map((t) => t.id)).toEqual(['mine', 'paid']); });
  it('이름만 적은 업무도 찾고, 맞는 것이 없으면 비운다', () => {
    expect(matchTargets(reading, 'a.jpg', [target('t', { title: '12월분 원천세 납부' })], TODAY)).toHaveLength(1);
    expect(matchTargets(reading, 'a.jpg', list.slice(0, 2), TODAY)).toEqual([]);
  });
  it('만들 수 있는 목록과 끝낼 수 있는 목록', () => {
    expect([canMake('taxes'), canMake('expenses'), canMake('maintenance'), canMake('inspections')]).toEqual([true, true, false, false]);
    expect([canFinish('taxes'), canFinish('waste'), canFinish('patrol'), canFinish('contracts')]).toEqual([true, true, false, false]);
  });
  it('사람이 적은 값은 바꾸지 않는다', () => {
    expect(fillData('taxes', { type: '원천세', amount: 500 }, { amount: 900, period: '2026년 12월분', type: '지방소득세' })).toEqual({ type: '원천세', amount: 500, period: '2026년 12월분' });
    expect(fillData('expenses', {}, { type: '원천세', amount: 10 })).toEqual({ amount: 10 });
  });
});
