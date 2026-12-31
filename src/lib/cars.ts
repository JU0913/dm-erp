// 법인차량 관리내역. 한 일과 다음 예정을 car-care 관리대장에 적고, 차는 차량 목록(vehicles)의 '회사 차량'을 쓴다.
import { CARE_TYPES } from '@/config/cars';
import { isClosed, type WorkRecord } from '@/lib/work';

export type CareType = (typeof CARE_TYPES)[number];
export const isCareType = (v: string): v is CareType => (CARE_TYPES as readonly string[]).includes(v);
/** 다음 날짜 칸의 이름과 할 일에 적을 이름. */
export const NEXT: Record<CareType, { label: string; title: string }> = {
  '보험 가입·갱신': { label: '보험 만기일', title: '자동차보험 갱신' }, '오일 교환': { label: '다음 교환 예정일', title: '오일 교환' }, '부품·타이어 교체': { label: '다음 교체 예정일', title: '부품·타이어 교체' },
  수리: { label: '다음 확인할 날', title: '수리 확인' }, '자동차 검사': { label: '다음 검사 만료일', title: '자동차 검사' }, '세차·기타': { label: '다음 예정일', title: '차량 관리' },
};
export function careType(text: string): CareType | undefined {
  const t = text.replace(/\s/g, '');
  if (/보험/.test(t)) return '보험 가입·갱신';
  if (/정기검사|종합검사|자동차검사/.test(t)) return '자동차 검사';
  if (/타이어|배터리|패드|와이퍼/.test(t)) return '부품·타이어 교체';
  if (/오일/.test(t)) return '오일 교환';
  if (/필터|교체/.test(t)) return '부품·타이어 교체';
  if (/수리|정비|판금|도색/.test(t)) return '수리';
  if (/세차/.test(t)) return '세차·기타';
}
export const isCompanyCar = (r: Pick<WorkRecord, 'menu' | 'data'>) => r.menu === 'vehicles' && r.data.type === '회사 차량';
export const plate = (r: Pick<WorkRecord, 'data'>) => String(r.data.car_no ?? '').trim();
/** 목록과 할 일에 쓰는 차 이름. */
export const carName = (r: Pick<WorkRecord, 'title' | 'data'>) => (plate(r) && !r.title.replace(/\s/g, '').includes(plate(r).replace(/\s/g, '')) ? `${r.title} ${plate(r)}` : r.title);
/** 서류 글자에 회사 차 번호가 있으면 그 차. */
export const carInText = <T extends { plate: string }>(text: string, cars: T[]): T | undefined => { const t = text.replace(/\s/g, ''); return cars.find((c) => c.plate.replace(/\s/g, '').length >= 6 && t.includes(c.plate.replace(/\s/g, ''))); };

/** 차 한 대의 요약: 구분마다 마지막으로 한 것과 다음 예정. */
export function careOf(records: WorkRecord[], carId: string) {
  const mine = records.filter((r) => r.menu === 'car-care' && r.equipment_id === carId);
  const done = mine.filter(isClosed).sort((a, b) => (b.done_on ?? '').localeCompare(a.done_on ?? '') || b.created_at.localeCompare(a.created_at));
  const plan = mine.filter((r) => !isClosed(r)).sort((a, b) => (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999'));
  return { done, plan, last: (type: CareType) => done.find((r) => r.data.type === type), next: (type: CareType) => plan.find((r) => r.data.type === type) };
}
