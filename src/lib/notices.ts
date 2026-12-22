// 할 일의 연차 촉구 항목에서 통지서를 열 때 채울 값을 만든다.
import { addDays, addMonths, formatDay } from '@/lib/dates';
import type { DocInput } from '@/lib/doc-engine/types';
import { accrualDays, firstYearEnd, splitLeave, type Entry, type Grant, type LeaveEmployee } from '@/lib/leave';
import type { Notice, Task } from '@/lib/tasks';

const KEY = /^leave:(monthly|\d{4})-([1-4])(r?):([0-9a-f-]{36})$/;
export type NoticeKey = { kind: 'monthly' | 'annual'; year: number | null; step: number; employeeId: string;
  /** 촉구서를 받은 직원의 사용 계획서를 확인하는 단계. 문서가 없다. */
  reply: boolean;
};

export function parseNoticeKey(key: string): NoticeKey | undefined {
  const match = key.match(KEY);
  if (!match) return undefined;
  const annual = match[1] !== 'monthly';
  const step = Number(match[2]);
  const reply = match[3] === 'r';
  if ((annual && step > 2) || (reply && step % 2 === 0)) return undefined;
  return { kind: annual ? 'annual' : 'monthly', year: annual ? Number(match[1]) : null, step, reply, employeeId: match[4] };
}
/** 1·3은 촉구서, 2·4는 지정 통보서. */
export const isDesignation = (key: NoticeKey) => key.step % 2 === 0;
export const noticeTemplate = (key: NoticeKey) => `leave_${key.kind}_${isDesignation(key) ? 2 : 1}`;

/** 촉구를 받고 사용 계획을 낼 수 있는 기간(근로기준법 제61조). */
const REPLY_DAYS = 10;
const text = (n: number) => String(Number(n.toFixed(2)));

export type NoticeData = {
  employee: LeaveEmployee; team: string; grant?: Grant; entries: Entry[]; holidays: { has(day: string): boolean }; earlyLeave: number;
  /** 촉구서를 받은 날. { 단계: 날짜 } */
  received: Record<number, string | undefined>; today: string;
};

type Days = { granted: number; remaining: number; planned: number };

/** 이 통지가 다루는 연차의 일수. 부여를 확정하지 않았거나 2027년 전이면 계산하지 않는다. */
function noticeDays(key: NoticeKey, { employee, grant, entries, holidays, earlyLeave, received, today }: NoticeData): { days?: Days; accrued?: number } {
  const annual = key.kind === 'annual';
  const year = Number(today.slice(0, 4));
  const split = grant && today >= '2027-01-01' && (!annual || key.year === year)
    ? splitLeave(employee, grant, entries, holidays, earlyLeave, year, today, today) : undefined;
  if (annual) {
    return split ? { days: { granted: split.annual.granted, remaining: Math.max(0, split.annual.granted - split.annual.used), planned: split.annual.planned } } : {};
  }
  // 추가 촉구는 앞 촉구서를 받은 뒤에 생긴 월차만 다룬다.
  const since = key.step > 2 ? received[1] ?? addMonths(addMonths(employee.hired_on, 12), -3) : '';
  const accrued = accrualDays(employee.hired_on).filter((d) => d > since && d <= today).length;
  return { accrued, days: split && { granted: accrued, remaining: Math.min(accrued, Math.max(0, split.old.granted - split.old.used)), planned: split.old.planned } };
}

/** 지정할 일수를 하루씩 나눈 빈 줄. 4.5일이면 1일 네 줄과 0.5일 한 줄. */
function blankDays(unset: number) {
  const rows = Array.from({ length: Math.max(1, Math.ceil(unset)) }, (_, i) => ({ day: null, amount: text(unset > i ? Math.min(1, unset - i) : 1), note: null }));
  return rows.slice(0, 31);
}

/** 계산할 수 없는 일수는 비워 둔다. 2026년에 쓴 월차는 이 시스템에 기록이 없다. */
export function noticeInput(key: NoticeKey, data: NoticeData): DocInput {
  const { employee, team, received, today } = data;
  const annual = key.kind === 'annual';
  const anniversary = addMonths(employee.hired_on, 12);
  const extra = !annual && key.step > 2;
  const input: DocInput = {
    name: employee.name, department: team || null, hired_on: employee.hired_on,
    kind: annual ? `정기 ${isDesignation(key) ? '통보' : '촉구'} (${key.year}년 연차)` : `${extra ? '추가' : '정기'} ${isDesignation(key) ? '통보' : '촉구'}`,
    period_start: annual ? `${key.year}-01-01` : employee.hired_on, period_end: annual ? `${key.year}-12-31` : firstYearEnd(employee.hired_on),
  };
  const { days, accrued } = noticeDays(key, data);

  if (isDesignation(key)) {
    const first = received[key.step - 1];
    const unset = days && Math.max(0, days.remaining - days.planned);
    return { ...input, first_received_on: first ?? null, reply_by: first ? addDays(first, REPLY_DAYS) : null, unset: unset === undefined ? null : text(unset), days: blankDays(unset ?? 1) };
  }
  return {
    ...input,
    granted: days ? text(days.granted) : accrued !== undefined ? text(accrued) : null,
    used: days ? text(days.granted - days.remaining) : null, remaining: days ? text(days.remaining) : null,
    planned: days && days.planned > 0 ? text(Math.min(days.planned, days.remaining)) : null, basis_on: today,
    designate_by: annual ? `${key.year}-10-31` : extra ? addDays(anniversary, -11) : addDays(addMonths(anniversary, -1), -1),
  };
}

type Closed = Pick<Task, 'source_key' | 'status' | 'done_on' | 'reply'>;

/**
 * 처리 결과와 연차 기록에 맞춰 할 일을 고른다.
 * - 안 쓴 연차가 0일이면 뺀다. 앞으로 쓸 계획은 아직 쓴 것이 아니므로 세지 않는다.
 * - 1차 촉구서를 준 직원은 10일 동안 '사용 계획서 확인'이 나온다.
 * - 계획서를 모두 냈거나 1차가 필요 없던 직원은 2차에서 뺀다.
 */
export function refineNotices(notices: Notice[], closed: Closed[], dataOf: (employeeId: string) => Omit<NoticeData, 'received' | 'today' | 'team'> | undefined, today: string): Notice[] {
  const rows = new Map(closed.map((c) => [c.source_key, c]));
  return notices.flatMap((notice) => {
    const key = parseNoticeKey(notice.key)!;
    const data = dataOf(key.employeeId);
    const base = notice.key.slice(0, notice.key.indexOf(`-${key.step}:`));
    const row = (step: number, reply = '') => rows.get(`${base}-${step}${reply}:${key.employeeId}`);
    const doneOn = (step: number) => { const r = row(step); return r?.status === 'done' ? r.done_on ?? undefined : undefined; };
    const firstStep = isDesignation(key) ? key.step - 1 : key.step;
    const first = row(firstStep);

    // 2026년에 생긴 월차는 이월 칸에 적어야 알 수 있다. 0이면 다 썼는지 안 적었는지 구분할 수 없어 계산하지 않는다.
    const known = data && (key.kind === 'annual' || data.employee.hired_on >= '2027-01-01' || (data.grant?.carried ?? 0) > 0);
    const { days } = known ? noticeDays(key, { ...data, team: '', received: { 1: doneOn(1), 3: doneOn(3) }, today }) : {};
    const found = days && { unused: days.remaining, fixed: Math.min(days.remaining, days.planned) };
    const started = key.kind === 'annual' || first !== undefined || (notice.start !== null && today >= notice.start);
    if (found && found.unused <= 0 && started) return [];

    if (!isDesignation(key)) {
      if (!first) return [{ ...notice, days: found }];
      const received = doneOn(key.step);
      if (!received || row(key.step, 'r')) return [];
      const due = addDays(received, REPLY_DAYS);
      return [{
        key: `${base}-${key.step}r:${key.employeeId}`, employee_id: notice.employee_id, title: notice.title.replace(/^.* · /, '사용 계획서 확인 · '),
        guide: `촉구서를 ${formatDay(received)}에 받았습니다. 계획서를 받으면 적힌 날짜를 월별 기록에 '연'으로 넣고, 아래에 결과를 남깁니다. 모두 냈으면 2차 통보 대상에서 자동으로 빠집니다.`,
        start: received, due, from: received, by: due, days: found,
      }];
    }
    if (first?.status === 'skipped' || row(firstStep, 'r')?.reply === 'full') return [];
    const received = doneOn(firstStep);
    const from = received ? addDays(received, REPLY_DAYS + 1) : null;
    const guide = [
      notice.guide,
      !received && '1차 촉구서를 준 기록이 없습니다. 1차를 기한 안에 주지 않았으면 2차만으로는 효력이 없습니다.',
      found && found.unused > 0 && found.fixed >= found.unused && '안 쓴 일수의 날짜가 모두 정해져 있어 새로 정할 날이 없습니다. 보내지 않아도 되는지 노무사에게 확인하고, 필요 없으면 그렇게 처리하세요.',
    ].filter(Boolean).join(' ');
    return [{ ...notice, guide, days: found, from: from && from > notice.by ? notice.by : from }];
  });
}
