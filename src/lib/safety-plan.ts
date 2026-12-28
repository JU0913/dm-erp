// 안전보건 연간계획. 따로 적지 않고 교육 일정과 기한이 있는 기록을 달마다 모은다.
import { REGISTERS, type RegisterKey } from '@/config/registers';
import type { readTraining } from '@/lib/training-data';
import { yearPlan } from '@/lib/training';
import { isClosed, ofMenu, workHref, type WorkRecord } from '@/lib/work';

/** 한 해 계획에 넣는 메뉴. */
export const PLAN_MENUS: RegisterKey[] = ['safety-policy', 'risk-rules', 'risk-training', 'risk-meetings', 'risk-assessments', 'risk-actions', 'risk-share', 'emergency', 'opinions', 'safety-review', 'work-environment', 'health-checks', 'musculoskeletal', 'inspections', 'fire-electric', 'air-measure', 'filters', 'protective'];
export type PlanLine = { key: string; day: string; title: string; kind: string; when: string; state: '완료' | '예정' | '늦음'; href: string };
type Training = Awaited<ReturnType<typeof readTraining>>;
export function safetyPlan({ records, training, year, today }: { records: WorkRecord[]; training: Training; year: number; today: string }): { month: number; daily: string; items: PlanLine[] }[] {
  const lines: (PlanLine & { month: number })[] = [
    ...yearPlan({ ...training, year, today }).filter((i) => i.state !== '안 함').map((i) => ({ month: i.month, key: `t-${i.course.id}-${i.slot ?? i.href}`, day: `${year}-${String(i.month).padStart(2, '0')}`, title: i.course.name, kind: '교육', when: i.when, state: i.state === '실시' ? '완료' as const : i.state === '늦음' ? '늦음' as const : '예정' as const, href: i.href })),
    ...ofMenu(records, ...PLAN_MENUS).flatMap((r) => {
      const day = r.done_on ?? r.due_on;
      if (!day?.startsWith(`${year}-`) || r.status === '종료' || r.status === '보류') return [];
      return [{ month: Number(day.slice(5, 7)), key: r.id, day, title: r.title, kind: REGISTERS[r.menu].label, when: `${Number(day.slice(8))}일${isClosed(r) ? '' : '까지'}`, state: isClosed(r) ? '완료' as const : day < today ? '늦음' as const : '예정' as const, href: workHref(r) }];
    }),
  ];
  return Array.from({ length: 12 }, (_, i) => {
    const prefix = `${year}-${String(i + 1).padStart(2, '0')}`;
    const count = (['tbm', 'patrol'] as const).flatMap((menu) => { const list = ofMenu(records, menu).filter((r) => r.due_on?.startsWith(prefix)); return list.length ? [`${menu === 'tbm' ? 'TBM' : '순회'} ${list.filter(isClosed).length}/${list.length}`] : []; });
    return { month: i + 1, daily: count.join(', '), items: lines.filter((l) => l.month === i + 1).sort((a, b) => a.day.localeCompare(b.day) || a.title.localeCompare(b.title, 'ko')).map(({ key, day, title, kind, when, state, href }) => ({ key, day, title, kind, when, state, href })) };
  });
}
