// 건강진단의 대상 직원과 받은 날. 결과나 병명은 적지 않는다. 기록은 관리대장(health-checks)의 data.roster에 JSON으로 둔다.
import { isDate } from '@/lib/company';
import { targetOf, type Person } from '@/lib/training';
import { workday, type Routine } from '@/lib/tasks';
import type { CheckKey } from '@/config/checks';
import type { WorkRecord } from '@/lib/work';

export type RosterEntry = { id: string; name: string; /** 받은 날 */ on: string | null };
export type Candidate = RosterEntry & { kind: string; department: string; tags: string[]; picked: boolean };
export const CHECKUPS = ['general', 'special', 'placement'] as const;
export const isCheckup = (check: string): check is (typeof CHECKUPS)[number] => (CHECKUPS as readonly string[]).includes(check);

export function readRoster(raw: unknown): RosterEntry[] {
  try {
    const list = JSON.parse(String(raw ?? '')) as unknown;
    if (!Array.isArray(list)) return [];
    const seen = new Set<string>();
    return list.slice(0, 200).flatMap((x: Partial<RosterEntry> | null) => {
      if (!x || typeof x.id !== 'string' || !/^[0-9a-f-]{36}$/.test(x.id) || seen.has(x.id)) return [];
      seen.add(x.id);
      return [{ id: x.id, name: String(x.name ?? '').slice(0, 50), on: typeof x.on === 'string' && isDate(x.on) ? x.on : null }];
    });
  } catch { return []; }
}
export function rosterSummary(roster: RosterEntry[]) {
  const left = roster.filter((r) => !r.on).map((r) => r.name);
  const names = left.join(', ');
  return { total: roster.length, done: roster.length - left.length, left, people: `${roster.length}명`, result: left.length ? '일부 남음' : '모두 받음', leftText: names.length > 200 ? `${left.length}명` : names };
}

type Births = ReadonlyMap<string, string | null>;
/** 등록 화면에 보여줄 직원. 새 기록이면 받아야 할 사람을 미리 골라 둔다. */
export function candidates(check: CheckKey, people: Person[], births: Births, records: WorkRecord[], today: string, record?: WorkRecord): Candidate[] {
  const year = Number((record?.due_on ?? today).slice(0, 4));
  const saved = readRoster(record?.data.roster);
  const past = records.filter((r) => r.id !== record?.id && r.data.check === check && r.data.roster).sort((a, b) => (b.due_on ?? '').localeCompare(a.due_on ?? ''));
  const before = readRoster(past[0]?.data.roster);
  const lastYear = new Set(past.flatMap((r) => readRoster(r.data.roster)).filter((r) => r.on?.startsWith(String(year - 1))).map((r) => r.id));
  return people.filter((p) => !p.left_on || p.left_on >= today || saved.some((s) => s.id === p.id)).map((p): Candidate => {
    const kind = targetOf(p).work_kind;
    const mine = saved.find((s) => s.id === p.id);
    const birth = Number(births.get(p.id)?.slice(0, 4));
    const office = check === 'general' && kind === '사무직';
    const tags = [
      p.left_on && p.left_on < today && '퇴사', p.hired_on.startsWith(String(year)) && '올해 입사',
      office && lastYear.has(p.id) && '지난해 받음', office && birth && (birth - year) % 2 === 0 && '올해 공단 검진 차례',
    ].filter((t): t is string => Boolean(t));
    const wanted = check === 'general' ? kind !== '대표' && !(office && lastYear.has(p.id)) : before.some((b) => b.id === p.id);
    return { id: p.id, name: p.name, department: p.department, kind, tags, on: mine?.on ?? null, picked: saved.length ? Boolean(mine) : wanted };
  });
}

/** 올해 일반건강진단 기록이 하나도 없으면 10월부터 알린다. 기록을 만들면 그 기록의 기한이 할 일이 된다. */
export function checkupRoutines(records: WorkRecord[], today: string, holidays: { has(day: string): boolean }): Routine[] {
  const year = today.slice(0, 4);
  if (today < `${year}-10-01`) return [];
  if (records.some((r) => r.menu === 'health-checks' && r.data.check === 'general' && (r.done_on ?? r.due_on ?? '').startsWith(year))) return [];
  const due = `${year}-12-31`;
  return [{ key: `checkup:${year}`, title: `${year}년 일반건강진단 받았는지 전 직원 확인`, risk: '높음', from: `${year}-10-01`, by: workday(due, -1, holidays), due, href: '/work/health-checks?new&check=general', label: '직원 명단 열기', recorded: true,
    guide: '현장직은 해마다, 사무직은 2년에 한 번 받습니다. 직원 명단을 열어 받은 날을 적고, 아직 안 받은 사람에게 알리세요. 국민건강보험공단 검진을 받았으면 인정됩니다.' }];
}
