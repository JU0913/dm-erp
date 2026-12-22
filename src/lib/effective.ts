// 시행일 이력에서 기준일에 유효한 행을 고르는 규칙. 날짜는 모두 'YYYY-MM-DD' 문자열이라 그대로 비교한다.
type Version = { effective_from: string; ended_on?: string | null };

export type VersionState = '현재' | '예정' | '지난';

export function todayInSeoul(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(now);
}

/** 시행일이 기준일 이전(당일 포함)인 행 중 가장 최근 행. 사용 종료일 다음 날부터는 유효하지 않다. */
export function pickEffective<T extends Version>(rows: T[], on: string): T | undefined {
  const latest = rows
    .filter((row) => row.effective_from <= on)
    .reduce<T | undefined>((best, row) => (!best || row.effective_from > best.effective_from ? row : best), undefined);
  return latest?.ended_on && latest.ended_on < on ? undefined : latest;
}

export function versionState<T extends Version>(row: T, rows: T[], on: string): VersionState {
  if (row.effective_from > on) return '예정';
  return pickEffective(rows, on) === row ? '현재' : '지난';
}
