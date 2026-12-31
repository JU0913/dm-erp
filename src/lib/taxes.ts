// 세금 업무의 이름만 보고 세금 종류와 귀속 기간, 납부 기한을 채운다. 사람이 고칠 수 있다.
import { addDays, addMonths } from '@/lib/dates';

export const TAX_TYPES = ['부가가치세', '원천세', '지방소득세', '법인세', '기타'] as const;
export type TaxType = (typeof TAX_TYPES)[number];
/** 줄여 쓰는 말까지 알아본다. 지방소득세를 먼저 본다('지방소득세(특별징수)'에 소득세가 들어 있다). */
export function taxType(text: string): TaxType | undefined {
  const t = text.replace(/\s/g, '');
  if (/지방소득세|특별징수/.test(t)) return '지방소득세';
  if (/원천(징수|세)|(근로|사업|퇴직|기타)소득세|갑근세/.test(t)) return '원천세';
  if (/부가(가치)?세/.test(t)) return '부가가치세';
  if (/법인세/.test(t)) return '법인세';
  if (/지방세|재산세|자동차세|주민세|등록면허세|취득세/.test(t)) return '기타';
}
/** '12월분', '2026년 12월', '2기 확정'을 귀속 기간으로 바꾼다. 해를 적지 않았으면 오늘에서 가장 가까운 지난 달로 본다. */
export function taxPeriod(text: string, today: string): { label: string; /** 달로 적은 것만. YYYY-MM */ month?: string } | undefined {
  const [y, m] = today.split('-').map(Number);
  const month = text.match(/(?:(20\d\d)\s*[년.\-/]\s*)?(?<!\d)(1[0-2]|0?[1-9])\s*월/);
  if (month) {
    const n = Number(month[2]);
    const year = month[1] ? Number(month[1]) : n > m + 1 ? y - 1 : y;
    return { label: `${year}년 ${n}월분`, month: `${year}-${String(n).padStart(2, '0')}` };
  }
  const half = text.match(/(?:(20\d\d)\s*년?\s*)?(?:제\s*)?([12])\s*기\s*(예정|확정)?/);
  if (half) return { label: `${half[1] ?? (Number(half[2]) === 2 && m <= 2 ? y - 1 : y)}년 ${half[2]}기${half[3] ? ` ${half[3]}` : ''}` };
}
/**
 * 원천세와 지방소득세 특별징수분은 준 달의 다음 달 10일(소득세법 제128조, 지방세법 제103조의13). 쉬는 날이면 다음 평일.
 * 반기별 납부 승인을 받은 회사는 7월 10일과 1월 10일이라 다르다. 그 밖의 세금은 신고 방식마다 달라 채우지 않는다.
 */
export function taxDue(text: string, today: string, off: readonly string[] = []): string | undefined {
  const type = taxType(text);
  const month = taxPeriod(text, today)?.month;
  if (!month || (type !== '원천세' && type !== '지방소득세')) return undefined;
  let day = `${addMonths(`${month}-01`, 1).slice(0, 7)}-10`;
  while ([0, 6].includes(new Date(`${day}T00:00:00Z`).getUTCDay()) || off.includes(day)) day = addDays(day, 1);
  return day;
}
/** 매달 내는 세금을 끝내면 만들 다음 달 업무. 달이 적힌 원천세와 지방소득세만. */
export function nextTax(title: string, data: { type?: unknown; period?: unknown }, today: string, off: readonly string[] = []) {
  const type = String(data.type || taxType(title) || '');
  const month = (taxPeriod(String(data.period ?? ''), today) ?? taxPeriod(title, today))?.month;
  if (!month || (type !== '원천세' && type !== '지방소득세')) return undefined;
  const next = addMonths(`${month}-01`, 1);
  const period = `${next.slice(0, 4)}년 ${Number(next.slice(5, 7))}월분`;
  const at = /(20\d\d\s*년\s*)?(?<!\d)(1[0-2]|0?[1-9])\s*월(\s*분)?/;
  return { title: at.test(title) ? title.replace(at, period) : `${period} ${type} 납부`, period, type, due_on: taxDue(`${period} ${type}`, next, off)! };
}
export const taxData = (text: string, today: string) => ({ type: taxType(text) ?? null, period: taxPeriod(text, today)?.label ?? null, amount: null });
