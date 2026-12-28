// 건물 주차증 발급 신청서. 관리대장의 차량 중 고른 것을 스캔한 빈 양식의 칸에 찍는다. 한 장에 4대까지 들어간다.
import { addMonths } from '@/lib/dates';
import { isDate } from '@/lib/company';
import type { WorkRecord } from '@/lib/work';

export const PARKING_PATH = '/work/vehicles/parking';
export const PER_SHEET = 4;
export const KINDS = { none: '표시하지 않음', regular: '정기 주차', monthly: '월정 주차' } as const;
export type Kind = keyof typeof KINDS;
/** 차량번호 말고 켜고 끌 수 있는 칸. */
export const COLUMNS = { driver: '운전자', shop: '상호', unit: '호수', model: '차종', phone: '전화번호', mobile: '휴대폰번호' } as const;
export type Column = keyof typeof COLUMNS;
const COLUMN_KEYS = Object.keys(COLUMNS) as Column[];
/** 신청서 한 장에 한 번 적는 내용. 다음 달에 그대로 이어받는다. */
export const COMMON = { email: 'E-mail 주소', shop: '상호', phone: '회사 전화번호', mobile: '휴대폰번호', belong: '신청인 소속', applicant: '신청인 성명' } as const;
export type CommonKey = keyof typeof COMMON;
const COMMON_KEYS = Object.keys(COMMON) as CommonKey[];

export const VEHICLE_TYPES = ['회사 차량', '직원 차량', '주차등록'] as const;
export type Vehicle = { id: string; no: string; type: string; driver: string; unit: string; model: string; mobile: string };
/** 호수 하나. until은 쓸 수 있는 마지막 달이고, 없으면 계속 쓴다. */
export type Unit = { id: string; name: string; fee: number; quota: number; indoor: number; until_month: string | null };
export type Request = Record<CommonKey, string> & {
  kind: Kind; date: string; columns: Column[];
  /** 상호·전화번호·휴대폰번호를 첫 줄에만 적는다. */
  firstOnly: boolean; vehicles: Vehicle[];
  /** 저장할 때의 호수별 대수와 요금. 나중에 요금이 바뀌어도 지난달의 계산은 그대로다. */
  units?: Unit[];
};
export type Input = Omit<Request, 'vehicles' | 'units'> & { ids: string[] };

const str = (v: unknown) => (typeof v === 'string' ? v : '');
export const toVehicle = (r: Pick<WorkRecord, 'id' | 'data' | 'title'>): Vehicle => ({
  id: r.id, no: str(r.data.car_no) || r.title, type: str(r.data.type), driver: str(r.data.user), unit: str(r.data.unit), model: str(r.data.model), mobile: str(r.data.mobile),
});
/** 회사 차량, 직원 차량, 나머지 순서. 같은 구분이면 등록한 순서다. */
export function sortVehicles<T extends Pick<WorkRecord, 'data' | 'created_at'>>(records: T[]): T[] {
  const rank = (r: T) => { const i = (VEHICLE_TYPES as readonly unknown[]).indexOf(r.data.type); return i < 0 ? VEHICLE_TYPES.length : i; };
  return [...records].sort((a, b) => rank(a) - rank(b) || a.created_at.localeCompare(b.created_at));
}

/** 매달 1일부터 말일까지라, 20일이 지나면 다음 달 신청서를 먼저 보여준다. */
export const defaultMonth = (today: string) => (Number(today.slice(8)) >= 20 ? addMonths(`${today.slice(0, 7)}-01`, 1) : today).slice(0, 7);
export const monthText = (month: string) => `${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월`;

/** 화면에서 온 값이나 저장된 값을 확인해서 읽는다. */
export function readInput(raw: unknown): Input | { error: string } {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const common = Object.fromEntries(COMMON_KEYS.map((k) => [k, str(r[k]).trim()])) as Record<CommonKey, string>;
  const long = COMMON_KEYS.find((k) => common[k].length > 60);
  if (long) return { error: `${COMMON[long]}은(는) 60자까지 쓸 수 있습니다.` };
  const date = str(r.date);
  if (date && !isDate(date)) return { error: '신청일을 확인해 주세요.' };
  const ids = Array.isArray(r.ids) ? r.ids.filter((x): x is string => typeof x === 'string' && /^[0-9a-f-]{36}$/.test(x)) : [];
  return {
    ...common, date, ids: [...new Set(ids)].slice(0, 100), firstOnly: r.firstOnly === true, kind: Object.hasOwn(KINDS, str(r.kind)) ? (r.kind as Kind) : 'none',
    columns: Array.isArray(r.columns) ? COLUMN_KEYS.filter((c) => (r.columns as unknown[]).includes(c)) : COLUMN_KEYS,
  };
}

/** 4대씩 나눈 종이. 고른 차가 없으면 빈 종이 한 장. */
export function sheets(vehicles: Vehicle[]): Vehicle[][] {
  const list: Vehicle[][] = [];
  for (let i = 0; i < Math.max(vehicles.length, 1); i += PER_SHEET) list.push(vehicles.slice(i, i + PER_SHEET));
  return list;
}
/** 한 줄에 찍을 글자. 차량에 휴대폰번호가 따로 있으면 그것을 쓴다. */
export function rowText(r: Request, v: Vehicle, index: number): Record<Column, string> & { no: string } {
  const shared = !r.firstOnly || index === 0;
  const all: Record<Column, string> = { driver: v.driver, shop: shared ? r.shop : '', unit: v.unit, model: v.model, phone: shared ? r.phone : '', mobile: v.mobile || (shared ? r.mobile : '') };
  return { no: v.no, ...(Object.fromEntries(COLUMN_KEYS.map((c) => [c, r.columns.includes(c) ? all[c] : ''])) as Record<Column, string>) };
}

/** 글자가 칸을 넘지 않는 크기(mm). 한글은 한 칸, 숫자와 영문은 0.6칸으로 본다. */
export function fitSize(text: string, width: number, max: number): number {
  const units = [...text].reduce((sum, c) => sum + (/[\u1100-\uffff]/.test(c) ? 1 : 0.62), 0);
  return units ? Math.min(max, (width - 1.6) / units) : max;
}

/** 지난번 신청과 견준 것. */
export function compare(before: Pick<Vehicle, 'id' | 'no'>[], after: Pick<Vehicle, 'id' | 'no'>[]) {
  const without = (a: Pick<Vehicle, 'id' | 'no'>[], b: Pick<Vehicle, 'id' | 'no'>[]) => a.filter((x) => !b.some((y) => y.id === x.id)).map((x) => x.no);
  return { added: without(after, before), removed: without(before, after) };
}

export const PASTE_ORDER = ['구분', '차량번호', '운전자', '호수', '차종', '휴대폰번호'] as const;
const TYPE_WORDS: Record<string, string> = { 법인: '회사 차량', 회사: '회사 차량', 직원: '직원 차량', 주차: '주차등록' };
export const readType = (word: string) => Object.entries(TYPE_WORDS).find(([k]) => word.startsWith(k))?.[1] ?? '';
const compact = (no: string) => no.replace(/\s/g, '');
/** 한국 자동차 번호. 앞에 지역 이름이 붙은 옛 번호와 띄어쓰기도 받는다. */
export const isCarNo = (no: string) => /^([가-힣]{2})?\d{1,3}[가-힣]\d{4}$/.test(compact(no));
/** 한 줄에 한 대씩 붙여 넣은 목록. 칸은 | 나 탭으로 나눈다(엑셀에서 복사하면 탭이다). */
export function readPaste(text: string): { vehicles: Omit<Vehicle, 'id'>[]; bad: number[] } {
  const vehicles: Omit<Vehicle, 'id'>[] = [];
  const bad: number[] = [];
  text.split('\n').forEach((line, i) => {
    if (!line.trim()) return;
    const cells = line.split(/[|\t]/).map((c) => c.trim());
    if (cells.includes('차량번호')) return; // 제목 줄
    const [type = '', no = '', driver = '', unit = '', model = '', mobile = ''] = cells;
    if (!isCarNo(no) || cells.some((c) => c.length > 50) || (type && !readType(type))) { bad.push(i + 1); return; }
    vehicles.push({ type: readType(type), no: compact(no), driver, unit, model, mobile });
  });
  return { vehicles, bad };
}
export const cleanCarNo = compact;

/** 'B201호'와 '201호'처럼 적는 방법이 달라도 같은 호수로 본다. */
export const unitKey = (name: string) => compact(name).toUpperCase().replace(/^B(?=\d)/, '').replace(/호$/, '');
const isOpen = (u: Unit, month: string) => !u.until_month || u.until_month >= month;
export const won = (n: number) => n.toLocaleString('ko-KR');

export type UnitRow = { unit: Unit; open: boolean; quota: number; cars: Vehicle[]; fee: number; over: boolean };
/** 그 달에 쓸 수 있는 대수와 고른 차를 견준다. total은 사용 중인 차 전체의 수. */
export function tally(units: Unit[], month: string, chosen: Vehicle[], total: number) {
  const rows = units.map((unit): UnitRow => {
    const open = isOpen(unit, month);
    const cars = chosen.filter((v) => unitKey(v.unit) === unitKey(unit.name));
    const quota = open ? unit.quota : 0;
    return { unit, open, quota, cars, fee: cars.length * unit.fee, over: cars.length > quota };
  // 뺀 호수는 두 달 동안만 알려주고, 고른 차가 남아 있으면 계속 보여준다.
  }).filter((r) => r.open || r.cars.length > 0 || r.unit.until_month! >= addMonths(`${month}-01`, -2).slice(0, 7));
  const unknown = chosen.filter((v) => !units.some((u) => unitKey(u.name) === unitKey(v.unit)));
  const sum = (f: (r: UnitRow) => number) => rows.reduce((n, r) => n + f(r), 0);
  const [quota, indoor, rest] = [sum((r) => r.quota), sum((r) => (r.open ? r.unit.indoor : 0)), Math.max(total - chosen.length, 0)];
  return { rows, unknown, quota, count: chosen.length, fee: sum((r) => r.fee), fullFee: sum((r) => r.quota * r.unit.fee), indoor, rest, short: Math.max(rest - indoor, 0) };
}

export const UNIT_ORDER = ['호수', '한 대 월 요금', '주차 가능 대수', '상가에 주차 대수', '마지막 달'] as const;
const count = (s: string) => { const n = s.replace(/[,\s원대]/g, ''); return n === '' ? 0 : /^\d{1,8}$/.test(n) ? Number(n) : NaN; };
export function readUnit(cells: string[]): Omit<Unit, 'id'> | { error: string } {
  const [name = '', fee = '', quota = '', indoor = '', until = ''] = cells.map((c) => c.trim());
  if (!name || name.length > 30 || !unitKey(name)) return { error: '호수를 확인해 주세요.' };
  const [f, q, i] = [count(fee), count(quota), count(indoor)];
  if (!(f <= 10_000_000)) return { error: `${name}의 요금을 숫자로 적어 주세요.` };
  if (!(q <= 100) || !(i <= 100)) return { error: `${name}의 대수를 숫자로 적어 주세요.` };
  if (until && !/^20\d\d-(0[1-9]|1[0-2])$/.test(until)) return { error: `${name}의 마지막 달을 확인해 주세요. 예: 2026-12` };
  return { name, fee: f, quota: q, indoor: i, until_month: until || null };
}
/** 한 줄에 하나씩 붙여 넣은 호수 목록. */
export function readUnits(text: string): Omit<Unit, 'id'>[] | { error: string } {
  const list: Omit<Unit, 'id'>[] = [];
  for (const line of text.split('\n')) {
    const cells = line.split(/[|\t]/);
    if (!line.trim() || cells[0].trim() === '호수') continue;
    const unit = readUnit(cells);
    if ('error' in unit) return unit;
    if (list.some((u) => unitKey(u.name) === unitKey(unit.name))) return { error: `${unit.name}이(가) 두 번 있습니다.` };
    list.push(unit);
  }
  return list.length ? list : { error: '붙여 넣은 내용이 없습니다.' };
}
