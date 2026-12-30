// 퇴사 뒤처리. 직원에게 퇴직일이 적히면 할 일과 확인 목록이 생긴다.
// 기한: 건강보험 상실신고는 자격을 잃은 날부터 14일(국민건강보험법 제9조), 임금·퇴직금은 14일(근로기준법 제36조). 2026-12-30 확인.
import { addDays, formatDay } from '@/lib/dates';
import { settleBy, type Paper } from '@/lib/papers';
import { workday, type Routine, type Task } from '@/lib/tasks';
import type { WorkRecord } from '@/lib/work';

/** 이 기능을 넣기 전에 그만둔 직원까지 밀린 일로 만들지 않는다. */
const SINCE = '2026-12-01';
export const LEAVING_KEY = /^leaving:(letter|insurance|pay):([0-9a-f-]{36})$/;
export const leavingKey = (key: string) => { const m = key.match(LEAVING_KEY); return m ? { step: m[1] as Step['step'], employeeId: m[2] } : undefined; };
/** 직원이 스스로 그만둔 것이 아니면 사직서가 없다. */
const NO_LETTER = ['계약 만료', '정년', '해고'];

type Leaver = { id: string; name: string; left_on: string | null };
export type Step = {
  key: string; step: 'letter' | 'insurance' | 'pay'; label: string; from: string; by: string; due: string; guide: string;
  /** 끝났으면 언제 어떻게. */
  done?: string; /** 처리 기록을 취소할 수 있는 할 일. */ taskId?: string;
};
type Sources = {
  /** 볼 수 있게 지정받지 않았으면 null. 사직서를 받았는지 알 수 없어 묻지 않는다. */
  papers: Pick<Paper, 'employee_id' | 'kind' | 'reason' | 'signed_on'>[] | null;
  tasks: Pick<Task, 'id' | 'source_key' | 'status' | 'done_on' | 'note'>[]; records: WorkRecord[]; holidays: { has(day: string): boolean };
};

export function leavingSteps({ id, name, left_on: left }: Leaver, { papers, tasks, records, holidays }: Sources): Step[] {
  if (!left || left < SINCE) return [];
  const make = (step: Step['step'], label: string, from: string, due: string, guide: string, done?: string): Step => {
    const key = `leaving:${step}:${id}`;
    const task = tasks.find((t) => t.source_key === key);
    const by = workday(due, -1, holidays);
    return { key, step, label, from: from > by ? by : from, by, due, guide, taskId: done ? undefined : task?.id, done: done ?? (task && (task.status === 'done' ? `${formatDay(task.done_on!)} 완료` : `필요 없음${task.note && ` (${task.note})`}`)) };
  };
  const paper = papers?.find((p) => p.employee_id === id && p.kind === 'resign');
  const report = records.find((r) => r.menu === 'insurance' && r.status === '완료' && r.data.type === '상실' && String(r.data.person ?? '').includes(name) && (r.done_on ?? '') >= addDays(left, -31));
  return [
    ...(papers && !NO_LETTER.includes(paper?.reason ?? '') ? [make('letter', '사직서 받기', addDays(left, -30), left, '사직서를 받으면 직원의 입퇴사 화면에서 퇴사 기록을 열어 받은 날과 보관 위치를 적습니다.', paper?.signed_on ? `${formatDay(paper.signed_on)} 받음` : undefined)] : []),
    make('insurance', '4대보험 상실신고', addDays(left, -7), addDays(left, 14), '건강보험은 퇴직한 다음 날부터 14일 안에, 국민연금·고용보험·산재보험은 다음 달 15일까지 신고합니다. 한 번에 신고할 수 있어 빠른 기한에 맞췄습니다. 세무사나 노무사에게 맡겼으면 신고가 끝났는지 확인한 뒤 기록하세요.', report && `${formatDay(report.done_on!)} 신고함`),
    make('pay', '남은 급여와 퇴직금 주기', addDays(left, -7), settleBy(left), '퇴직한 날부터 14일 안에 임금과 퇴직금 등을 모두 줍니다. 늦추려면 14일 안에 직원과 합의해 서면으로 남깁니다.'),
  ];
}

export const leavingHref = (employeeId: string) => `/hr/employees?id=${employeeId}&tab=papers`;
/** 남은 것만 할 일로 만든다. */
export function leavingRoutines(people: Leaver[], sources: Sources): Routine[] {
  return people.flatMap((p) => leavingSteps(p, sources).filter((s) => !s.done).map((s): Routine => ({
    key: s.key, title: `${s.label} · ${p.name}`, guide: `${formatDay(p.left_on!)} 퇴직. ${s.guide}`, risk: s.step === 'letter' ? '보통' : '높음', from: s.from, by: s.by, due: s.due,
    href: leavingHref(p.id), label: '퇴사 처리 보기', recorded: s.step === 'letter',
  })));
}
