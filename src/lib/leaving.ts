// 입사와 퇴사 뒤처리. 직원에게 입사일이나 퇴직일이 적히면 할 일과 확인 목록이 생긴다.
// 기한: 건강보험 상실신고는 자격을 잃은 날부터 14일(국민건강보험법 제9조), 임금·퇴직금은 14일(근로기준법 제36조). 2026-12-30 확인.
import { addDays, formatDay } from '@/lib/dates';
import { settleBy, type Paper } from '@/lib/papers';
import { workday, type Routine, type Task } from '@/lib/tasks';
import type { WorkRecord } from '@/lib/work';

/** 이 기능을 넣기 전에 그만둔 직원까지 밀린 일로 만들지 않는다. */
const SINCE = '2026-12-01';
export const LEAVING_KEY = /^(leaving|hire):(letter|insurance|pay|car|contract|join):([0-9a-f-]{36})$/;
export const leavingKey = (key: string) => { const m = key.match(LEAVING_KEY); return m ? { hire: m[1] === 'hire', step: m[2] as Step['step'], employeeId: m[3] } : undefined; };
/** 직원이 스스로 그만둔 것이 아니면 사직서가 없다. */
const NO_LETTER = ['계약 만료', '정년', '해고'];

type Leaver = { id: string; name: string; left_on: string | null; hired_on?: string; position?: string };
export type Step = {
  key: string; step: 'letter' | 'insurance' | 'pay' | 'car' | 'contract' | 'join'; label: string; from: string; by: string; due: string; guide: string;
  /** 해당 기록을 적으면 저절로 체크되는 것. 어디에 적는지. */
  clears?: string;
  /** 끝났으면 언제 어떻게. */
  done?: string; /** 처리 기록을 취소할 수 있는 할 일. */ taskId?: string;
};
type Sources = {
  /** 볼 수 있게 지정받지 않았으면 null. 사직서를 받았는지 알 수 없어 묻지 않는다. */
  papers: (Pick<Paper, 'employee_id' | 'kind' | 'reason' | 'signed_on'> & Partial<Pick<Paper, 'delivered_on'>>)[] | null;
  tasks: Pick<Task, 'id' | 'source_key' | 'status' | 'done_on' | 'note'>[]; records: WorkRecord[]; holidays: { has(day: string): boolean };
};

const pastOf = (r: WorkRecord, type: string, name: string, after: string) => r.menu === 'insurance' && r.status === '완료' && r.data.type === type && String(r.data.person ?? '').includes(name) && (r.done_on ?? '') >= after;

export function leavingSteps({ id, name, left_on: left, hired_on: hired = '', position = '' }: Leaver, { papers, tasks, records, holidays }: Sources): Step[] {
  const make = (step: Step['step'], label: string, from: string, due: string, guide: string, done?: string, clears?: string): Step => {
    const key = `${['contract', 'join'].includes(step) ? 'hire' : 'leaving'}:${step}:${id}`;
    const task = tasks.find((t) => t.source_key === key);
    const by = workday(due, -1, holidays);
    return { key, step, label, from: from > by ? by : from, by, due, guide, clears, taskId: done ? undefined : task?.id, done: done ?? (task && (task.status === 'done' ? `${formatDay(task.done_on!)} 완료` : `필요 없음${task.note && ` (${task.note})`}`)) };
  };
  const steps: Step[] = [];
  if (hired >= SINCE && !position.startsWith('대표')) {
    const contract = papers?.find((p) => p.employee_id === id && p.kind === 'contract');
    const joined = records.find((r) => pastOf(r, '취득', name, addDays(hired, -7)));
    if (papers) steps.push(make('contract', '근로계약서 쓰고 1부 주기', addDays(hired, -7), hired, '일을 시작하기 전에 근로계약서를 쓰고 직원에게 1부를 줍니다.', contract?.signed_on && contract.delivered_on ? `${formatDay(contract.delivered_on)} 줌` : undefined, '근로계약서를 등록하고 서명한 날과 1부 준 날을 적으면'));
    steps.push(make('join', '4대보험 취득신고', hired, addDays(hired, 14), '건강보험은 입사한 날부터 14일 안에, 국민연금·고용보험·산재보험은 다음 달 15일까지 신고합니다. 한 번에 신고할 수 있어 빠른 기한에 맞췄습니다. 세무사나 노무사에게 맡겼으면 신고가 끝났는지 확인한 뒤 기록하세요.', joined && `${formatDay(joined.done_on!)} 신고함`));
  }
  if (!left || left < SINCE) return steps;
  const paper = papers?.find((p) => p.employee_id === id && p.kind === 'resign');
  const report = records.find((r) => pastOf(r, '상실', name, addDays(left, -31)));
  // 직원 차로 주차 등록이 남아 있을 때만 나온다. 차량 기록을 종료로 바꾸면 사라진다.
  const car = records.find((r) => r.menu === 'vehicles' && r.status !== '종료' && r.data.type !== '회사 차량' && String(r.data.user ?? '').trim() === name);
  return [
    ...steps,
    ...(papers && !NO_LETTER.includes(paper?.reason ?? '') ? [make('letter', '사직서 받기', addDays(left, -30), left, '사직서를 받으면 직원의 입퇴사 화면에서 퇴사 기록을 열어 받은 날과 보관 위치를 적습니다.', paper?.signed_on ? `${formatDay(paper.signed_on)} 받음` : undefined, "퇴사 기록에 '사직서 받은 날'을 적으면")] : []),
    make('insurance', '4대보험 상실신고', addDays(left, -7), addDays(left, 14), '건강보험은 퇴직한 다음 날부터 14일 안에, 국민연금·고용보험·산재보험은 다음 달 15일까지 신고합니다. 한 번에 신고할 수 있어 빠른 기한에 맞췄습니다. 세무사나 노무사에게 맡겼으면 신고가 끝났는지 확인한 뒤 기록하세요.', report && `${formatDay(report.done_on!)} 신고함`),
    make('pay', '남은 급여와 퇴직금 주기', addDays(left, -7), settleBy(left), '퇴직한 날부터 14일 안에 임금과 퇴직금 등을 모두 줍니다. 늦추려면 14일 안에 직원과 합의해 서면으로 남깁니다.'),
    ...(car ? [make('car', '주차 등록 빼기', addDays(left, -7), left, '건물에 등록한 직원 차량을 뺍니다. 다음 주차증 신청서에서 빠지게 차량 기록을 종료로 바꾸세요.', undefined, `차량 목록에서 이 직원의 차를 '종료'로 바꾸면`)] : []),
  ];
}

export const leavingHref = (employeeId: string) => `/hr/employees?id=${employeeId}&tab=papers`;
/** 남은 것만 할 일로 만든다. */
export function leavingRoutines(people: Leaver[], sources: Sources): Routine[] {
  return people.flatMap((p) => leavingSteps(p, sources).filter((s) => !s.done).map((s): Routine => {
    const hire = s.key.startsWith('hire:');
    return {
      key: s.key, title: `${s.label} · ${p.name}`, guide: `${hire ? `${formatDay(p.hired_on!)} 입사` : `${formatDay(p.left_on!)} 퇴직`}. ${s.guide}`, risk: ['letter', 'car'].includes(s.step) ? '보통' : '높음', from: s.from, by: s.by, due: s.due,
      href: leavingHref(p.id), label: hire ? '입사 처리 보기' : '퇴사 처리 보기', recorded: Boolean(s.clears), clears: s.clears, ...(s.step === 'car' && { legal: false }),
    };
  }));
}
