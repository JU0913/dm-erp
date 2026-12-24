import { registerPath } from '@/config/registers';
import { addDays } from '@/lib/dates';
import { workday, type Routine } from '@/lib/tasks';
import { isClosed, type WorkRecord } from '@/lib/work';

/** 직원이 손으로 적을 시간이 필요해서, 조사 기한 두 달 전부터 증상조사표를 먼저 나눠 주게 알린다. 조사 자체는 관리대장의 기한이 할 일이 된다. */
export function mskRoutines(records: WorkRecord[], holidays: { has(day: string): boolean }): Routine[] {
  return records.filter((r) => r.menu === 'musculoskeletal' && !isClosed(r) && r.due_on).map((r) => {
    const due = addDays(r.due_on!, -40);
    return {
      key: `msk:symptom:${r.id}`, title: '근골격계 증상조사표 나눠주고 받기', risk: '보통', from: addDays(r.due_on!, -60), by: workday(due, -1, holidays), due, href: `${registerPath('musculoskeletal')}?id=${r.id}`, label: '근골격계 조사 열기',
      guide: '판금부, 도장부, 공장장에게 증상조사표를 인쇄해 나눠 주고 직접 적게 합니다. 받은 종이는 5년 보관하고, 통계에 쓰는 답만 ERP에 옮깁니다.',
    };
  });
}
