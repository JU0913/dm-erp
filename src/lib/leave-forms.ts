// 연차 대체합의서와 월별 확인서에 채울 값을 월별 기록에서 만든다.
import type { DocInput } from '@/lib/doc-engine/types';
import {
  balanceOn, dayOfWeek, earlyLeaveDays, FIRST_YEAR, isExempt, isWorkday, LAST_YEAR, monthRange, needsPriorUsed, summarize, type Entry, type Grant, type LeaveEmployee,
} from '@/lib/leave';

export type LeaveForm = { year: number; month: number | null; template: string };
/** '2027'은 그 해의 합의서, '2027-01'은 그 달의 확인서. */
export function parseLeaveForm(value: string): LeaveForm | undefined {
  const match = value.match(/^(\d{4})(?:-(0[1-9]|1[0-2]))?$/);
  const year = Number(match?.[1]);
  if (!match || year < FIRST_YEAR || year > LAST_YEAR) return undefined;
  return { year, month: match[2] ? Number(match[2]) : null, template: match[2] ? 'leave_monthly_confirm' : 'leave_agreement' };
}

export type LeaveFormData = {
  people: (LeaveEmployee & { department: string })[]; entries: Entry[]; holidays: { has(day: string): boolean }; grants: Map<string, Grant>; earlyLeave: number; today: string;
};
type Prepared = { input: DocInput; warnings: string[] };

const date = (day: string) => Number(day.slice(8));
const weekday = (day: string) => '일월화수목금토'[dayOfWeek(day)];
const text = (n: number) => String(Number(n.toFixed(2)));
const byDay = (a: Entry, b: Entry) => a.work_date.localeCompare(b.work_date);

export function agreementInput(year: number, { people, entries, holidays }: LeaveFormData): Prepared {
  const staff = people.filter((e) => !isExempt(e));
  const names = new Map(staff.map((e) => [e.id, e.name]));
  const early = entries.filter((e) => e.code === '조' && isWorkday(e.work_date, holidays) && names.has(e.employee_id)).sort(byDay);
  let most = 0;
  const plan = Array.from({ length: 12 }, (_, i) => i + 1).flatMap((month) => {
    const { from, to } = monthRange(year, month);
    const mine = early.filter((e) => e.work_date >= from && e.work_date <= to);
    if (!mine.length) return [];
    const { all } = earlyLeaveDays(year, month, holidays);
    const days = [...new Set(mine.map((e) => e.work_date))];
    const counts = [...names.keys()].map((id) => mine.filter((e) => e.employee_id === id).length).filter((n) => n > 0);
    const [low, high] = [Math.min(...counts), Math.max(...counts)];
    most = Math.max(most, high);
    return [{
      month: `${month}월`,
      everyone: days.some((d) => all.includes(d)) ? `${days.filter((d) => all.includes(d)).map(date).join('·')}일(금)` : null,
      split: days.filter((d) => !all.includes(d)).map((d) => `${date(d)}일(${weekday(d)}): ${mine.filter((e) => e.work_date === d).map((e) => names.get(e.employee_id)).join(', ')}`).join('\n') || null,
      count: low === high ? `${high}회` : `${low}~${high}회`,
    }];
  });
  const warnings = ['근로자대표를 고른 뒤, 선임 서명자 목록에서 그 사람은 빼 주세요.'];
  if (!plan.length) warnings.push('배정한 조기퇴근이 없어 계획표가 비어 있습니다. 월별 기록에서 먼저 배정하세요.');
  else warnings.push('조기퇴근 조항에는 "직원이 희망하는 요일"이라고 되어 있지만 계획표는 회사가 정한 날입니다. 실제 방식에 맞는지 노무사에게 확인하고 고치세요.');
  if (most > 4) warnings.push(`조항에는 "월 8시간"인데 한 달에 ${most}회(${most * 2}시간)인 달이 있습니다.`);
  return { input: { year: `${year}년`, plan, signers: staff.map((e) => ({ name: e.name, team: [e.department, e.position].filter(Boolean).join(' ') || null })) }, warnings };
}

export function confirmInput(year: number, month: number, { people, entries, holidays, grants, earlyLeave, today }: LeaveFormData): Prepared {
  const { from, to } = monthRange(year, month);
  const staff = people.filter((e) => !isExempt(e));
  const unknown: string[] = [];
  const rows = staff.map((e) => {
    const all = entries.filter((x) => x.employee_id === e.id && isWorkday(x.work_date, holidays)).sort(byDay);
    const mine = all.filter((x) => x.work_date >= from && x.work_date <= to);
    const { count, used } = summarize(mine, holidays, earlyLeave, to);
    const grant = grants.get(e.id);
    const known = grant && !needsPriorUsed(e, grant, year);
    if (!known) unknown.push(e.name);
    const left = known ? balanceOn(e, grant, all, holidays, earlyLeave, year, to) : undefined;
    const days = (code: Entry['code'], label: string) => {
      const list = mine.filter((x) => x.code === code).map((x) => date(x.work_date));
      return list.length ? `${label} ${list.join('·')}일` : '';
    };
    const early = mine.filter((x) => x.code === '조').map((x) => date(x.work_date));
    return {
      name: e.name, early: early.length ? `${early.join('·')}일` : null, times: String(count.조),
      off: [days('연', '연차'), days('반', '반차'), days('공', '공가'), days('결', '결근')].filter(Boolean).join(', ') || null,
      used: text(used), left: left === undefined ? null : left < 0 ? `0 (${text(-left)}일 더 쉼, 유급)` : text(left),
    };
  });
  const warnings: string[] = [];
  if (today < to) warnings.push(`${month}월이 아직 끝나지 않았습니다. 마지막 조기퇴근이 지난 뒤에 서명을 받으세요.`);
  if (unknown.length) warnings.push(`부여 일수를 확정하지 않았거나 2026년에 쓴 월차를 적지 않아 남은 연차가 빈칸인 직원: ${unknown.join(', ')}`);
  return {
    input: {
      month: `${year}년 ${month}월`, people: rows,
      statement: earlyLeave > 0
        ? `본인은 아래 날짜에 2시간씩 조기퇴근하였고, 연차휴가 대체사용 합의에 따라 1회당 연차 ${text(earlyLeave)}일을 사용한 것으로 처리하는 데 동의합니다. 연차·반차 사용 내역도 아래와 같음을 확인합니다.`
        : '본인은 아래 날짜에 2시간씩 조기퇴근하였음을 확인합니다. 조기퇴근은 연차에서 빼지 않습니다. 연차·반차 사용 내역도 아래와 같음을 확인합니다.',
    },
    warnings,
  };
}
