// 공통 관리대장(work_records)의 계산. 칸의 뜻은 src/config/registers.ts에 있다.
import { checkDef, checksOf, isCheck, type CheckKey } from '@/config/checks';
import { findRegister, registerPath, REGISTERS, type Register, type RegisterKey } from '@/config/registers';
import type { FieldDef } from '@/lib/company';
import { addDays, addMonths } from '@/lib/dates';
import type { Item, Risk } from '@/lib/tasks';

export const PAPERS = ['필요 없음', '받을 예정', '받음'] as const;
export const EVIDENCES = ['종이 서류', '첨부 파일', '직접 확인'] as const;
export type WorkStatus = '예정' | '진행 중' | '보류' | '완료' | '사용 중' | '종료';
export type WorkData = Record<string, string | number | null>;
export type WorkRecord = {
  id: string; menu: RegisterKey; title: string; status: WorkStatus; risk: Risk; due_on: string | null; owner_id: string | null;
  equipment_id: string | null; source_id: string | null; data: WorkData; note: string; paper: (typeof PAPERS)[number]; paper_place: string;
  done_on: string | null; evidence: (typeof EVIDENCES)[number] | null; evidence_note: string; created_at: string; updated_at: string;
};
export const WORK_COLUMNS = 'id, menu, title, status, risk, due_on, owner_id, equipment_id, source_id, data, note, paper, paper_place, done_on, evidence, evidence_note, created_at, updated_at';
export type WorkFile = { id: string; record_id: string; name: string; files: { mime: string; size: number; storage_path: string } | null };

export const workHref = (r: Pick<WorkRecord, 'id' | 'menu'>) => `${registerPath(r.menu)}?id=${r.id}`;
/** 점검·검사 기록이면 그 항목. 항목을 적기 전의 기록은 메뉴와 구분으로 알아본다. */
export function checkOf(r: Pick<WorkRecord, 'menu' | 'data'>): CheckKey | undefined {
  if (isCheck(r.data.check)) return r.data.check;
  const list = checksOf(r.menu);
  if (list.length === 1) return list[0];
  const old: Record<string, CheckKey> = { 일반: 'general', 특수: 'special', '배치 전': 'placement', 소방: 'fire', 전기: 'electric' };
  return list.find((k) => k === old[String(r.data.type)]);
}
/** 그 기록에 적는 칸. 점검·검사는 항목마다 다르다. */
export const fieldsOf = (menu: RegisterKey, check?: CheckKey): FieldDef[] => (check ? checkDef(check).fields : (REGISTERS[menu] as Register).fields);
export const isClosed = (r: Pick<WorkRecord, 'status'>) => r.status === '완료' || r.status === '종료';
export const leadOf = (menu: string) => findRegister(menu)?.lead ?? 14;
/** 개선조치가 필요한데 아직 이어 만든 개선조치가 없는 점검. */
export const needsAction = (r: WorkRecord, all: WorkRecord[]) => r.data.result === '조치 필요' && !all.some((x) => x.source_id === r.id);

/** 목록에 보여줄 상태. 기한이 지났거나 가까우면 그것을 먼저 알린다. */
export function workState(r: WorkRecord, today: string): string {
  if (isClosed(r) || !r.due_on) return r.status;
  if (r.due_on < today) return '기한 지남';
  if (r.due_on === today) return '오늘 마감';
  return r.due_on <= addDays(today, 3) ? `임박 D-${Math.round((Date.parse(r.due_on) - Date.parse(today)) / 86_400_000)}` : r.status;
}

export const STATES = { open: '미완료', overdue: '기한 지남', soon: '30일 안', done: '완료·종료', paper: '받을 서류', action: '조치 필요' } as const;
export type StateKey = keyof typeof STATES;
export const isState = (v?: string): v is StateKey => Object.hasOwn(STATES, v ?? '');
const SOON = 30;
export function inState(r: WorkRecord, state: StateKey | undefined, today: string, all: WorkRecord[]): boolean {
  switch (state) {
    case 'open': return !isClosed(r);
    case 'overdue': return !isClosed(r) && Boolean(r.due_on && r.due_on < today);
    case 'soon': return !isClosed(r) && Boolean(r.due_on && r.due_on >= today && r.due_on <= addDays(today, SOON));
    case 'done': return isClosed(r);
    case 'paper': return r.paper === '받을 예정';
    case 'action': return needsAction(r, all);
    default: return true;
  }
}

export const PERIODS = { month: '이번 달', last: '지난달', year: '올해', prev: '지난해' } as const;
export type PeriodKey = keyof typeof PERIODS;
export const isPeriod = (v?: string): v is PeriodKey => Object.hasOwn(PERIODS, v ?? '');
/** 기록의 기준일. 실제로 한 날 → 기한 → 등록한 날 순서다. */
export const dayOf = (r: WorkRecord) => r.done_on ?? (typeof r.data.on === 'string' ? r.data.on : null) ?? r.due_on ?? seoulDay(r.created_at);
export const seoulDay = (at: string) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(at));
export function inPeriod(day: string, period: PeriodKey | undefined, today: string): boolean {
  if (!period) return true;
  if (period === 'year' || period === 'prev') return day.startsWith(String(Number(today.slice(0, 4)) - Number(period === 'prev')));
  return day.startsWith(period === 'month' ? today.slice(0, 7) : addMonths(`${today.slice(0, 7)}-01`, -1).slice(0, 7));
}
export const matchesText = (r: WorkRecord, q: string) => {
  const text = [r.title, r.note, r.paper_place, ...Object.values(r.data)].join(' ').toLowerCase();
  return q.toLowerCase().split(/\s+/).filter(Boolean).every((t) => text.includes(t));
};
/** 급한 것부터. 끝난 것은 최근에 끝난 순서로 뒤에 둔다. */
export const byUrgency = (a: WorkRecord, b: WorkRecord) => Number(isClosed(a)) - Number(isClosed(b))
  || (isClosed(a) ? dayOf(b).localeCompare(dayOf(a)) : (a.due_on ?? '9999').localeCompare(b.due_on ?? '9999')) || a.title.localeCompare(b.title);

/** TBM은 날마다 적지만 서명지는 한 주에 한 장이다. 할 일에는 주마다 하나만 띄운다. */
function tbmWeeks(records: WorkRecord[]): Item[] {
  const weeks = new Map<string, WorkRecord[]>();
  for (const r of records) {
    if (r.menu !== 'tbm' || isClosed(r) || !r.due_on || r.status === '보류') continue;
    const monday = addDays(r.due_on, -((new Date(`${r.due_on}T00:00:00Z`).getUTCDay() + 6) % 7));
    weeks.set(monday, [...(weeks.get(monday) ?? []), r]);
  }
  return [...weeks].map(([monday, list]): Item => {
    const due = list.map((r) => r.due_on!).sort().at(-1)!;
    return { ref: `work:tbm-${monday}`, title: '주간 TBM 일지 서명받아 올리기', risk: '보통', from: due, by: due, due, href: `${registerPath('tbm')}?w=${monday}`, menu: 'tbm' };
  });
}
/** 기한이 있는 기록을 할 일과 달력에 놓는다. */
export function workItems(records: WorkRecord[]): Item[] {
  // 보험 만기를 법인차량 관리에 적었으면 차량 목록의 만료일로 또 알리지 않는다.
  const insured = new Set(records.filter((r) => r.menu === 'car-care' && !isClosed(r) && r.data.type === '보험 가입·갱신').map((r) => r.equipment_id));
  return [...tbmWeeks(records), ...records.flatMap((r): Item[] => (r.menu === 'tbm' || (r.menu === 'vehicles' && insured.has(r.id)) || isClosed(r) || !r.due_on || r.status === '보류' ? [] : [{
    ref: `work:${r.id}`, title: r.menu === 'postings' ? `게시물 바꾸거나 떼기: ${r.title}` : r.title, risk: r.risk, from: addDays(r.due_on, -leadOf(r.menu)), by: r.due_on, due: r.due_on, href: checkOf(r) ? `${workHref(r)}&done` : workHref(r), menu: r.menu,
  }]))];
}

/** 다음 차례에도 그대로 쓰는 칸. 날짜, 금액, 결과, 찾아낸 내용은 매번 달라서 비운다. */
const FRESH = new Set(['result', 'outcome', 'invoice', 'stage', 'period', 'left']);
export const carryOver = ({ fields }: Pick<Register, 'fields'>, data: WorkData, check = false): WorkData => ({
  ...Object.fromEntries(fields.filter((f) => f.key === 'cycle' || (!['date', 'number'].includes(f.type ?? 'text') && !FRESH.has(f.key)
    && (check ? !['hazard', 'number'].includes(f.key) : f.type !== 'textarea' || f.key === 'hazard'))).map((f) => [f.key, data[f.key] ?? null])),
  ...(isCheck(data.check) && { check: data.check }),
});
/** 날짜나 금액을 꼭 적어야 하는 대장은 다음 차례를 미리 만들 수 없다. */
export const canRepeat = (register: Register) => register.kind === 'task' && !register.fields.some((f) => f.required && ['date', 'number'].includes(f.type ?? 'text'));

export const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;
export function showValue(field: FieldDef, value: string | number | null | undefined): string {
  if (value === null || value === undefined || value === '') return '';
  return field.type === 'number' ? Number(value).toLocaleString('ko-KR') : String(value);
}
const amount = (r: WorkRecord, key = 'amount') => (typeof r.data[key] === 'number' ? (r.data[key] as number) : 0);
export const sum = (records: WorkRecord[], key = 'amount') => records.reduce((total, r) => total + amount(r, key), 0);
export const ofMenu = (records: WorkRecord[], ...menus: RegisterKey[]) => records.filter((r) => menus.includes(r.menu));

/** 완료 처리에 필요한 근거가 있는지. */
export function checkFinish(v: { done_on: string; evidence: string; evidence_note: string; place: string; files: number }, today: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v.done_on) || v.done_on > today) return '끝낸 날을 확인해 주세요. 오늘보다 뒤일 수 없습니다.';
  if (!(EVIDENCES as readonly string[]).includes(v.evidence)) return '무엇으로 확인했는지 골라 주세요.';
  if (v.evidence === '종이 서류' && !v.place) return '종이 서류를 어디에 보관했는지 적어 주세요.';
  if (v.evidence === '첨부 파일' && !v.files) return '첨부한 파일이 없습니다. 먼저 파일을 올리거나 다른 근거를 골라 주세요.';
  if (v.evidence === '직접 확인' && !v.evidence_note) return '무엇을 직접 확인했는지 적어 주세요.';
  return undefined;
}
/** 카드번호 전체로 보이는 값. */
export const hasCardNo = (text: string) => /(?:\d[ -]?){13,16}/.test(text);
export const isRegisterKey = (key: string): key is RegisterKey => Object.hasOwn(REGISTERS, key);
/** 이름과 기한만으로 등록할 수 있는 메뉴. 꼭 적어야 할 칸이 있거나 민감한 메뉴는 그 화면에서 등록한다. */
export const QUICK_MENUS = (Object.keys(REGISTERS) as RegisterKey[]).filter((key) => {
  const r: Register = REGISTERS[key];
  return r.kind === 'task' && !r.area && checksOf(key).length < 2 && r.equipment !== 'required' && !r.fields.some((f) => f.required);
});
