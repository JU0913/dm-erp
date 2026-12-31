// 날짜 계산. 모두 'YYYY-MM-DD' 문자열이다.
export function addDays(day: string, n: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + n);
  return date.toISOString().slice(0, 10);
}

/** 엑셀 EDATE와 같다. 없는 날이면 그 달의 마지막 날. */
export function addMonths(day: string, n: number): string {
  const [y, m, d] = day.split('-').map(Number);
  const last = new Date(Date.UTC(y, m + n, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + n, Math.min(d, last))).toISOString().slice(0, 10);
}

export const formatDay = (day: string) =>
  `${Number(day.slice(0, 4))}년 ${Number(day.slice(5, 7))}월 ${Number(day.slice(8))}일(${'일월화수목금토'[new Date(`${day}T00:00:00Z`).getUTCDay()]})`;
/** 목록에 쓰는 짧은 날짜. 12.31 (목) */
export const shortDay = (day: string) => `${Number(day.slice(5, 7))}.${Number(day.slice(8))} (${'일월화수목금토'[new Date(`${day}T00:00:00Z`).getUTCDay()]})`;
