// 산업재해 기록. 근거: 산업안전보건법 시행규칙 제72조(기록), 제73조(산업재해조사표).
import { isDate } from '@/lib/company';
import { addMonths, formatDay } from '@/lib/dates';
import { workday, type Routine } from '@/lib/tasks';

export const ABSENCES = ['확인 중', '3일 이상', '3일 미만'] as const;
export const CLAIMS = ['신청 전', '심사 중', '승인', '불승인', '신청 안 함'] as const;
export type Accident = {
  id: string; employee_id: string | null; victim: string; occurred_on: string; occurred_time: string | null; place: string; injury: string;
  description: string; cause: string; prevention: string; absence: (typeof ABSENCES)[number]; rest_days: number | null;
  claim: (typeof CLAIMS)[number]; applied_on: string | null; decided_on: string | null; reported_on: string | null; evidence: string; note: string;
};
export type AccidentInput = Omit<Accident, 'id'>;

/** 산재로 세는 기록. 불승인된 것만 뺀다. */
export const counts = (a: Pick<Accident, 'claim'>) => a.claim !== '불승인';
export const accidentPath = (id: string) => `/safety/accidents?id=${id}`;
/** ERP로 교육을 관리하기 시작한 해. */
const CUT_START = 2027;
const KEY = /^accident:([0-9a-f-]{36})$/;
export const accidentKey = (id: string) => `accident:${id}`;
export const accidentId = (key: string) => key.match(KEY)?.[1];

/** 산업재해조사표를 낼 기한. 낼 필요가 없거나 이미 냈으면 없다. */
export const reportDue = (a: Accident): string | undefined =>
  !counts(a) || a.absence === '3일 미만' || a.reported_on ? undefined : addMonths(a.occurred_on, 1);

export function checkAccident(a: AccidentInput, today: string): string | undefined {
  if (!a.victim) return '다친 사람을 고르거나 이름을 적어 주세요.';
  if (!isDate(a.occurred_on) || a.occurred_on < '2015-01-01') return '사고가 난 날을 확인해 주세요.';
  if (!a.description) return '어떻게 다쳤는지 적어 주세요.';
  for (const [day, name] of [[a.occurred_on, '사고가 난 날'], [a.applied_on, '산재 신청한 날'], [a.decided_on, '승인·불승인된 날'], [a.reported_on, '조사표 낸 날']] as const) {
    if (!day) continue;
    if (!isDate(day)) return `${name}을 확인해 주세요.`;
    if (day > today) return `${name}은 오늘보다 뒤일 수 없습니다.`;
    if (day < a.occurred_on) return `${name}은 사고가 난 날보다 빠를 수 없습니다.`;
  }
  if (a.applied_on && a.decided_on && a.decided_on < a.applied_on) return '승인·불승인된 날은 산재 신청한 날보다 빠를 수 없습니다.';
  if (a.rest_days !== null && !(Number.isInteger(a.rest_days) && a.rest_days >= 0 && a.rest_days <= 3000)) return '실제로 쉰 날수는 숫자로 적어 주세요.';
  return undefined;
}

/** 조사표를 내야 하는 사고를 할 일로 만든다. 제목에 다친 사람의 이름을 넣지 않는다. */
export function accidentRoutines(accidents: Accident[], holidays: { has(day: string): boolean }): Routine[] {
  return accidents.flatMap((a) => {
    const due = reportDue(a);
    if (!due) return [];
    return [{
      key: accidentKey(a.id), title: `산업재해조사표 제출 · ${formatDay(a.occurred_on)} 사고`, risk: '높음' as const, from: a.occurred_on, by: workday(due, -1, holidays), due,
      href: accidentPath(a.id), label: '산업재해 기록 열기', recorded: true,
      guide: `${a.absence === '확인 중' ? '3일 이상 쉬어야 하는지 병원 소견을 먼저 확인하세요. 3일 이상이면 ' : ''}사고가 난 날부터 1개월 안에 관할 고용노동청에 산업재해조사표를 냅니다. 근로복지공단에 산재를 신청했어도 따로 내야 합니다. 이미 냈으면 기록에 낸 날을 적으세요.`,
    }];
  });
}

const CUT_KEY = /^training-cut:(\d{4})$/;
export const cutYear = (key: string) => key.match(CUT_KEY)?.[1];
export const CUT_PATH = '/training/settings';

/** 전년도 산재 기록이 없고 아직 감면을 켜지 않았으면, 1월에 조회하고 켜도록 할 일로 알린다. 켜면 사라진다. */
export function cutRoutines({ today, accidentYears, clean, holidays }: { today: string; accidentYears: { get(year: number): number | undefined }; clean: number[]; holidays: { has(day: string): boolean } }): Routine[] {
  const year = Number(today.slice(0, 4));
  if (year < CUT_START || accidentYears.get(year - 1) || clean.includes(year)) return [];
  const due = `${year}-01-31`;
  return [{
    key: `training-cut:${year}`, title: `산재 현황 조회하고 ${year}년 교육시간 감면 켜기`, risk: '낮음', from: workday(`${year}-01-02`, 1, holidays), by: workday(due, -1, holidays), due,
    href: CUT_PATH, label: '교육 대상·기준 열기', recorded: true,
    guide: `ERP에 ${year - 1}년 산재 기록이 없습니다. 산업안전포털의 사업장 산업재해 현황 조회에서 정말 없었는지 확인하고 화면을 보관한 뒤, 교육 대상·기준에서 감면을 켜면 정기 안전보건교육 시간이 절반이 됩니다. ${year - 1}년에 산재가 있었으면 산업재해에 적으세요. 그러면 이 할 일은 사라집니다.`,
  }];
}
