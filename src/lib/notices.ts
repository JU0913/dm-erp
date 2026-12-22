// 할 일의 연차 촉구 항목에서 통지서를 열 때 채울 값을 만든다.
import { addDays, addMonths } from '@/lib/dates';
import type { DocInput } from '@/lib/doc-engine/types';
import { accrualDays, firstYearEnd, splitLeave, type Entry, type Grant, type LeaveEmployee } from '@/lib/leave';

const KEY = /^leave:(monthly|\d{4})-([1-4]):([0-9a-f-]{36})$/;
export type NoticeKey = { kind: 'monthly' | 'annual'; year: number | null; step: number; employeeId: string };

export function parseNoticeKey(key: string): NoticeKey | undefined {
  const match = key.match(KEY);
  if (!match) return undefined;
  const annual = match[1] !== 'monthly';
  const step = Number(match[2]);
  if (annual && step > 2) return undefined;
  return { kind: annual ? 'annual' : 'monthly', year: annual ? Number(match[1]) : null, step, employeeId: match[3] };
}
/** 1·3은 촉구서, 2·4는 지정 통보서. */
export const isDesignation = (key: NoticeKey) => key.step % 2 === 0;
export const noticeTemplate = (key: NoticeKey) => `leave_${key.kind}_${isDesignation(key) ? 2 : 1}`;

const text = (n: number) => String(Number(n.toFixed(2)));

export type NoticeData = {
  employee: LeaveEmployee; team: string; grant?: Grant; entries: Entry[]; holidays: { has(day: string): boolean }; earlyLeave: number;
  /** 촉구서를 받은 날. { 단계: 날짜 } */
  received: Record<number, string | undefined>; today: string;
};

/** 계산할 수 없는 일수는 비워 둔다. 2026년에 쓴 월차는 이 시스템에 기록이 없다. */
export function noticeInput(key: NoticeKey, { employee, team, grant, entries, holidays, earlyLeave, received, today }: NoticeData): DocInput {
  const annual = key.kind === 'annual';
  const end = annual ? `${key.year}-12-31` : firstYearEnd(employee.hired_on);
  const anniversary = addMonths(employee.hired_on, 12);
  const extra = !annual && key.step > 2;
  const input: DocInput = {
    name: employee.name, department: team || null, hired_on: employee.hired_on,
    kind: annual ? `정기 ${isDesignation(key) ? '통보' : '촉구'} (${key.year}년 연차)` : `${extra ? '추가' : '정기'} ${isDesignation(key) ? '통보' : '촉구'}`,
    period_start: annual ? `${key.year}-01-01` : employee.hired_on, period_end: end,
  };

  const year = Number(today.slice(0, 4));
  const split = grant && today >= '2027-01-01' && (!annual || key.year === year)
    ? splitLeave(employee, grant, entries, holidays, earlyLeave, year, today, today) : undefined;
  let days: { granted: number; remaining: number; planned: number } | undefined;
  let accrued: number | undefined;
  if (annual) {
    if (split) days = { granted: split.annual.granted, remaining: Math.max(0, split.annual.granted - split.annual.used), planned: split.annual.planned };
  } else {
    // 추가 촉구는 앞 촉구서를 받은 뒤에 생긴 월차만 다룬다.
    const since = extra ? received[1] ?? addMonths(anniversary, -3) : '';
    accrued = accrualDays(employee.hired_on).filter((d) => d > since && d <= today).length;
    if (split) days = { granted: accrued, remaining: Math.min(accrued, Math.max(0, split.old.granted - split.old.used)), planned: split.old.planned };
  }

  if (isDesignation(key)) {
    const first = received[key.step - 1];
    input.first_received_on = first ?? null;
    input.reply_by = first ? addDays(first, 10) : null;
    input.unset = days ? text(Math.max(0, days.remaining - days.planned)) : null;
    input.days = [{ day: null, amount: '1', note: null }];
    return input;
  }
  return {
    ...input,
    granted: days ? text(days.granted) : accrued !== undefined ? text(accrued) : null,
    used: days ? text(days.granted - days.remaining) : null, remaining: days ? text(days.remaining) : null,
    planned: days && days.planned > 0 ? text(Math.min(days.planned, days.remaining)) : null, basis_on: today,
    designate_by: annual ? `${key.year}-10-31` : extra ? addDays(anniversary, -11) : addDays(addMonths(anniversary, -1), -1),
  };
}
