// TBM(작업 전 안전점검회의) 주제 고르기와 위험성평가 잇기. 주제는 'TBM 주제' 메뉴(tbm-topics)에 있고 화면에서 고친다.
import { addDays } from '@/lib/dates';
import { mondayOf, weekday } from '@/lib/views';
import { dayOf, isClosed, ofMenu, workHref, type WorkData, type WorkRecord } from '@/lib/work';

/** 주제를 고르지 않은 일지의 이름. */
export const PLAIN = '작업 전 안전점검회의';
/** 실제 아차사고와 개선조치를 보며 하는 회의. */
export const REVIEW = '아차사고·개선';
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];
const str = (r: Pick<WorkRecord, 'data'>, key: string) => String(r.data[key] ?? '');
export const linesOf = (v: unknown) => String(v ?? '').split('\n').map((s) => s.trim()).filter(Boolean);

function inSeason(season: string, day: string): boolean {
  const month = Number(day.slice(5, 7));
  if (season.startsWith('여름')) return month >= 6 && month <= 9;
  if (season.startsWith('겨울')) return month >= 11 || month <= 3;
  return true;
}
/** 그 요일의 주제 가운데 가장 오래 하지 않은 것. 한 번도 안 한 것끼리는 먼저 등록한 순서다. used는 주제마다 가장 가까이 쓴 날. */
export function pickTopic(topics: WorkRecord[], used: Map<string, string>, day: string): WorkRecord | undefined {
  const live = topics.filter((t) => !isClosed(t) && inSeason(str(t, 'season'), day));
  const of = (d: string) => live.filter((t) => (str(t, 'weekday') || '아무 날') === d);
  const list = [of(DAYS[weekday(day)]), of('아무 날'), live].find((l) => l.length) ?? [];
  return [...list].sort((a, b) => (used.get(a.title) ?? '').localeCompare(used.get(b.title) ?? '') || a.created_at.localeCompare(b.created_at) || a.title.localeCompare(b.title, 'ko'))[0];
}
export function usedDays(records: WorkRecord[]): Map<string, string> {
  const used = new Map<string, string>();
  for (const r of ofMenu(records, 'tbm')) { const d = r.due_on ?? dayOf(r); if (d > (used.get(r.title) ?? '')) used.set(r.title, d); }
  return used;
}
/** 주제에서 일지로 옮기는 칸. */
export const topicData = (t: WorkRecord): WorkData => Object.fromEntries(['category', 'hazard', 'action', 'checks'].map((k) => [k, t.data[k] ?? null]));

/** 오늘부터 다음 주 금요일까지의 평일. 지난 날은 하지 않은 회의를 만들지 않도록 넣지 않는다. */
export function autoDays(today: string, holidays: { has(day: string): boolean }): string[] {
  const last = addDays(mondayOf(today), 11);
  const days: string[] = [];
  for (let d = today; d <= last; d = addDays(d, 1)) if (![0, 6].includes(weekday(d)) && !holidays.has(d)) days.push(d);
  return days;
}
/** 아직 주제가 없는 일지. 사용자가 무엇이든 적었으면 건드리지 않는다. */
export const isPlain = (r: WorkRecord) => r.menu === 'tbm' && r.status === '예정' && r.title === PLAIN && !['category', 'hazard', 'action', 'checks'].some((k) => r.data[k]);
export type TbmPlan = { add: { day: string; topic: WorkRecord }[]; fill: { record: WorkRecord; topic: WorkRecord }[] };
/** 자동으로 넣을 것. taken은 이미 일지가 있거나 일부러 지운 날. */
export function planDays(records: WorkRecord[], days: string[], taken: Set<string>): TbmPlan {
  const topics = ofMenu(records, 'tbm-topics');
  const used = usedDays(records);
  const plan: TbmPlan = { add: [], fill: [] };
  for (const day of [...days].sort()) {
    const plain = ofMenu(records, 'tbm').filter((r) => r.due_on === day && isPlain(r));
    if (!plain.length && taken.has(day)) continue;
    const topic = pickTopic(topics, used, day);
    if (!topic) continue;
    used.set(topic.title, day);
    if (plain.length) plan.fill.push({ record: plain[0], topic }); else plan.add.push({ day, topic });
  }
  return plan;
}

export type Linked = { key: string; label: string; text: string; href: string };
const hits = (words: string[], r: WorkRecord) => { const text = [r.title, r.data.hazard, r.data.current].join(' ').toLowerCase(); return words.some((w) => text.includes(w)); };
const wordsOf = (topic?: WorkRecord) => str({ data: topic?.data ?? {} }, 'words').toLowerCase().split(',').map((w) => w.trim()).filter((w) => w.length > 1);
const topicOf = (record: WorkRecord, all: WorkRecord[]) => ofMenu(all, 'tbm-topics').find((t) => t.title === record.title);
const LEVEL: Record<string, number> = { 높음: 0, 보통: 1, 낮음: 2 };
/** 오늘 주제와 이어지는 우리 회사의 위험. 위험성평가와 아차사고, 끝나지 않은 개선조치에서 찾는다. */
export function linkedRisks(record: WorkRecord, all: WorkRecord[]): Linked[] {
  const day = record.due_on ?? dayOf(record);
  const line = (r: WorkRecord, label: string, text: string): Linked => ({ key: r.id, label, text, href: workHref(r) });
  const near = (days: number) => ofMenu(all, 'near-miss').filter((r) => dayOf(r) <= day && dayOf(r) >= addDays(day, -days)).sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
  if (str(record, 'category') === REVIEW) return [
    ...near(30).slice(0, 3).map((r) => line(r, '아차사고', r.title)),
    ...ofMenu(all, 'tbm').filter((r) => r.id !== record.id && r.data.found && r.due_on && r.due_on <= day && r.due_on >= addDays(day, -7)).slice(0, 3).map((r) => line(r, 'TBM에서 찾음', str(r, 'found'))),
    ...ofMenu(all, 'risk-actions').filter((r) => !isClosed(r)).sort((a, b) => (a.due_on ?? '').localeCompare(b.due_on ?? '')).slice(0, 4).map((r) => line(r, '개선조치', `${r.title}${r.due_on ? ` (${r.due_on}까지)` : ''}`)),
  ];
  const words = wordsOf(topicOf(record, all));
  if (!words.length) return [];
  return [
    ...ofMenu(all, 'risk-assessments').filter((r) => hits(words, r)).sort((a, b) => (LEVEL[str(a, 'level')] ?? 3) - (LEVEL[str(b, 'level')] ?? 3)).slice(0, 3).map((r) => line(r, `위험성평가${r.data.level ? ` ${r.data.level}` : ''}`, `${r.title}: ${str(r, 'hazard')}`)),
    ...near(180).filter((r) => hits(words, r)).slice(0, 2).map((r) => line(r, '아차사고', r.title)),
  ];
}
/** 이 위험을 함께 나눈 TBM. 위험성평가 결과를 직원에게 알린 기록이 된다. */
export const sharedIn = (assessment: WorkRecord, all: WorkRecord[]): WorkRecord[] =>
  ofMenu(all, 'tbm').filter((r) => r.status === '완료' && hits(wordsOf(topicOf(r, all)), assessment)).sort((a, b) => dayOf(b).localeCompare(dayOf(a)));
