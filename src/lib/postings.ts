// 게시·비치 서류의 현황. 붙인 기록은 관리대장(postings)에서, MSDS는 MSDS 메뉴의 표시에서 가져온다.
import { MIN_WAGES, MONTH_HOURS, POSTING_ITEMS, type PostingItem } from '@/config/postings';
import { formatDay } from '@/lib/dates';
import { workday, type Routine } from '@/lib/tasks';
import { isClosed, ofMenu, type WorkRecord } from '@/lib/work';

/** 12월에는 다음 해의 최저임금을 붙여야 한다. */
export const wageYear = (today: string) => Number(today.slice(0, 4)) + Number(today.slice(5, 7) === '12');
export type PostingState = 'posted' | 'due' | 'missing' | 'none';
export type PostingRow = { item: PostingItem; state: PostingState; note: string; records: WorkRecord[] };
const inUse = (records: WorkRecord[]) => ofMenu(records, 'postings').filter((r) => !isClosed(r));
const placeText = (r: WorkRecord) => [r.data.place, typeof r.data.on === 'string' ? `${formatDay(r.data.on)} 붙임` : ''].filter(Boolean).join(' · ');

export function postingRows(all: WorkRecord[], today: string): PostingRow[] {
  const open = inUse(all);
  return POSTING_ITEMS.map((item): PostingRow => {
    if (item.key === 'msds') {
      const products = ofMenu(all, 'msds').filter((r) => !isClosed(r));
      const left = products.filter((r) => r.data.posted !== '게시함').length;
      return { item, records: [], state: products.length && !left ? 'posted' : 'missing', note: !products.length ? 'MSDS 메뉴에 등록한 제품이 없습니다' : left ? `제품 ${products.length}개 중 ${left}개 남음` : `제품 ${products.length}개 모두 게시함` };
    }
    const mine = open.filter((r) => r.data.item === item.label);
    const records = item.key === 'wage' ? mine.filter((r) => Number(r.data.year) === wageYear(today)) : mine;
    if (records.some((r) => r.due_on && r.due_on < today)) return { item, records, state: 'due', note: '바꾸거나 뗄 날이 지났습니다' };
    if (records.length) return { item, records, state: 'posted', note: records.map(placeText).join(' / ') };
    if (item.need !== 'must') return { item, records, state: 'none', note: item.need === 'case' ? '해당하는 일이 있을 때만' : '권하는 것' };
    return { item, records, state: 'missing', note: item.key === 'wage' ? `${wageYear(today)}년 것을 ${wageYear(today) - 1}년 12월 31일까지` : '붙인 기록이 없습니다' };
  });
}
/** 법정 서류가 아니라 회사가 따로 붙인 것. */
export const customPostings = (all: WorkRecord[]) => inUse(all).filter((r) => !POSTING_ITEMS.some((i) => i.label === r.data.item));

/** 해마다 12월에 다음 해 최저임금을 붙이는 일. 붙였다고 기록하면 사라진다. */
export function postingRoutines(all: WorkRecord[], today: string, holidays: { has(day: string): boolean }): Routine[] {
  const year = wageYear(today);
  const row = postingRows(all, today).find((r) => r.item.key === 'wage')!;
  if (row.records.length) return [];
  const due = `${year - 1}-12-31`;
  return [{ key: `posting:wage:${year}`, title: `${year}년 최저임금 안내문 붙이기`, risk: '보통', from: `${year - 1}-12-01`, by: workday(due, -1, holidays), due, href: '/postings?item=wage', label: '안내문 인쇄·기록', recorded: true,
    guide: '새 최저임금은 시작하기 전날인 12월 31일까지 직원에게 알려야 합니다. 안내문을 인쇄해 붙이고 게시 현황에 붙인 날을 적으세요.' }];
}

export const wageOf = (year: number, typed?: number) => { const hourly = MIN_WAGES[year] ?? typed; return hourly ? { hourly, daily: hourly * 8, monthly: hourly * MONTH_HOURS } : undefined; };

export type Contact = { id?: string; name: string; role: string; phone: string };
export type Contacts = { people: Contact[]; outside: Contact[]; note: string };
export const OUTSIDE: Contact[] = [{ name: '화재·구급', role: '', phone: '119' }, { name: '경찰', role: '', phone: '112' }, ...['가까운 병원', '건물 관리실', '전기·가스 고장'].map((name) => ({ name, role: '', phone: '' }))];
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const readList = (v: unknown): Contact[] => (Array.isArray(v) ? v : []).slice(0, 100).map((x) => x as Record<string, unknown>).map((x) => ({
  ...(typeof x?.id === 'string' && /^[0-9a-f-]{36}$/.test(x.id) && { id: x.id }), name: str(x?.name, 50), role: str(x?.role, 50), phone: str(x?.phone, 30),
})).filter((x) => x.name);
export function readContacts(raw: unknown): Contacts {
  const r = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return { people: readList(r.people), outside: readList(r.outside), note: str(r.note, 300) };
}
/** 저장한 뒤 새로 들어오거나 그만둔 사람. */
export function contactChanges<T extends { id: string; name: string }>(people: Contact[], staff: T[]) {
  return { joined: staff.filter((s) => !people.some((p) => p.id === s.id)), left: people.filter((p) => p.id && !staff.some((s) => s.id === p.id)) };
}
