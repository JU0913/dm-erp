// 정비 자격인력. 근거: 자동차관리법 시행규칙 제135조(선임·해임 신고 20일), 제136조의2(교육 3년).
import { registerPath } from '@/config/registers';
import { addDays, formatDay } from '@/lib/dates';
import { workday, type Routine } from '@/lib/tasks';
import { isClosed, workHref, type WorkRecord } from '@/lib/work';

export const REPORT_DAYS = 20;
type Staff = { id: string; name: string; left_on: string | null };
const day = (r: WorkRecord, key: string) => (typeof r.data[key] === 'string' ? (r.data[key] as string) : null);
const isChief = (r: WorkRecord) => r.data.type === '정비책임자';

export type Technician = { record: WorkRecord; chief: boolean; /** 지금 인원으로 세는지 */ active: boolean; left: string | null; issues: string[] };
export function technicianState(records: WorkRecord[], staff: Staff[], today: string): { list: Technician[]; active: number; chiefs: number } {
  const byId = new Map(staff.map((s) => [s.id, s]));
  const list = records.filter((r) => r.menu === 'technicians' && !isClosed(r) && r.data.type !== '검사원').map((record): Technician => {
    const left = byId.get(record.owner_id ?? '')?.left_on ?? null;
    const gone = [left, day(record, 'ended_on')].filter((d): d is string => Boolean(d)).sort()[0] ?? null;
    const active = !gone || gone >= today;
    const chief = isChief(record);
    const issues = [
      ...(chief && active && !day(record, 'on') ? ['선임일 입력 필요'] : []), ...(chief && active && day(record, 'on') && !day(record, 'reported_on') ? ['선임 신고 필요'] : []),
      ...(chief && gone && !day(record, 'closed_on') ? ['해임 신고 필요'] : []), ...(!chief && gone && !active ? ['퇴사 정리 필요'] : []),
    ];
    return { record, chief, active, left: gone, issues };
  });
  const now = list.filter((t) => t.active);
  return { list, active: new Set(now.map((t) => t.record.owner_id ?? t.record.id)).size, chiefs: now.filter((t) => t.chief).length };
}

/** 선임·해임 신고 기한과 인원 부족을 할 일로 만든다. 자격인력 기록에 날짜를 적으면 사라진다. */
export function technicianRoutines({ records, staff, required, today, holidays }: { records: WorkRecord[]; staff: Staff[]; required: number; today: string; holidays: { has(day: string): boolean } }): Routine[] {
  const { list, active, chiefs } = technicianState(records, staff, today);
  const make = (r: { key: string; title: string; from: string; due: string; href: string; guide: string }): Routine => ({
    ...r, risk: '높음', by: workday(r.due, -1, holidays), from: r.from > workday(r.due, -1, holidays) ? workday(r.due, -1, holidays) : r.from, label: '자격인력 기록 열기', recorded: true,
  });
  const routines = list.flatMap(({ record, chief, left }): Routine[] => {
    const href = `${workHref(record)}&edit`;
    const on = day(record, 'on');
    if (chief && on && !left && !day(record, 'reported_on')) {
      return [make({ key: `technician:on:${record.id}`, title: `정비책임자 선임 신고 · ${record.title}`, from: on, due: addDays(on, REPORT_DAYS), href,
        guide: `선임한 날(${formatDay(on)})부터 20일 안에 자동차정비사업조합에 선임신고서와 자격증 사본을 냅니다. 냈으면 자격인력 기록에 '선임 신고한 날'을 적으세요.` })];
    }
    if (chief && left && !day(record, 'closed_on')) {
      return [make({ key: `technician:off:${record.id}`, title: `정비책임자 해임 신고 · ${record.title}`, from: left, due: addDays(left, REPORT_DAYS), href,
        guide: `그만두는 날(${formatDay(left)})부터 20일 안에 자동차정비사업조합에 해임신고서를 냅니다. 새 정비책임자를 선임하고 그 신고도 함께 하세요. 냈으면 '해임 신고한 날'을 적고 상태를 '종료'로 바꿉니다.` })];
    }
    if (!chief && left && left < today) {
      return [make({ key: `technician:left:${record.id}`, title: `자격인력 퇴사 정리 · ${record.title}`, from: left, due: addDays(left, 15), href,
        guide: '퇴사한 자격인력입니다. 남은 인원이 필요한 수를 채우는지 보고, 구청에 변경할 것이 있는지 확인한 뒤 상태를 종료로 바꾸세요.' })];
    }
    return [];
  });
  // 한 명도 등록하지 않았으면 아직 쓰지 않는 것으로 보고 재촉하지 않는다.
  if (!list.length || !required) return routines;
  const problem = active < required ? `정비 자격인력 ${required - active}명 모자람` : chiefs === 0 ? '정비책임자 정하기' : null;
  if (problem) {
    routines.push(make({ key: `technician:short:${today.slice(0, 7)}`, title: problem, from: today, due: addDays(today, 7), href: registerPath('technicians'),
      guide: `자격인력이 ${required}명 필요한데 지금 ${active}명입니다(정비책임자 ${chiefs}명). 자격증이 있는 직원을 등록하거나 새로 뽑으세요. 필요 인원이 바뀌었으면 정비업 인허가 화면에서 고칩니다.` }));
  }
  return routines;
}
