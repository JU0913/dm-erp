// 메뉴마다 내용에 맞는 화면. 기록은 모두 같은 표(work_records)에 있고, 보여주는 모양만 다르다.
// 검색하거나 조건을 고르면 예전처럼 목록이 나온다.
import type { RegisterKey } from '@/config/registers';

export type View =
  /** 설비 카드 */ | { kind: 'tiles' }
  /** 서류 모습 카드 */ | { kind: 'papers' }
  /** 시작부터 끝까지의 막대. start는 시작일 칸. */ | { kind: 'bars'; start?: string }
  /** 단계판. by가 없으면 상태로 나눈다. blank는 아직 고르지 않은 기록이 모이는 칸. */ | { kind: 'board'; by?: string; columns?: string[]; blank?: string; show?: string[] }
  /** 달력 */ | { kind: 'month' }
  /** 요일판 */ | { kind: 'week' }
  /** 받을 돈과 줄 돈 */ | { kind: 'trade' }
  /** 구분별 금액. spent가 있으면 편성과 집행을 견준다. */ | { kind: 'totals'; amount: string; by?: string; spent?: string; monthly?: boolean }
  /** 지난번부터 다음 기한까지 얼마나 왔는지 */ | { kind: 'clock'; how: string }
  /** 명함 */ | { kind: 'contacts'; lines: string[]; call?: string }
  /** 구분별 묶음 */ | { kind: 'shelves'; by: string; show: string[] }
  /** 지분 */ | { kind: 'shares'; amount: string }
  /** 날짜순 이력 */ | { kind: 'history'; show: string[] }
  /** 작업별 위험 */ | { kind: 'risks' }
  /** 주차 자리 */ | { kind: 'slots' };
export type ViewKind = View['kind'];

export const VIEW_LABEL: Record<ViewKind, string> = {
  tiles: '카드', papers: '서류', bars: '기간', board: '단계', month: '달력', week: '요일', trade: '받을 돈·줄 돈', totals: '금액', clock: '남은 기한', contacts: '명함', shelves: '묶음', shares: '지분', history: '이력', risks: '작업별', slots: '주차 자리',
};

export const VIEWS: Record<RegisterKey, View> = {
  shareholders: { kind: 'shares', amount: 'shares' },
  officers: { kind: 'bars', start: 'appointed_on' },
  'registry-changes': { kind: 'board', show: ['agent'] },
  meetings: { kind: 'history', show: ['type', 'decision'] },
  contracts: { kind: 'bars', start: 'start_on' },
  disputes: { kind: 'board', by: 'stage', columns: ['내용증명', '협의', '조정', '소송', '종결'], show: ['partner', 'agency'] },
  permits: { kind: 'papers' },
  insurance: { kind: 'board', by: 'type', columns: ['취득', '상실', '보수 변경', '기타'], show: ['person', 'agency'] },
  cards: { kind: 'shelves', by: 'company', show: ['last4', 'user', 'pay_day'] },
  loans: { kind: 'bars' },
  sales: { kind: 'trade' },
  expenses: { kind: 'totals', amount: 'amount', by: 'type', monthly: true },
  'fixed-costs': { kind: 'totals', amount: 'amount' },
  taxes: { kind: 'month' },
  'director-money': { kind: 'totals', amount: 'amount', by: 'type' },
  closing: { kind: 'board', show: ['type', 'period'] },
  'safety-policy': { kind: 'papers' },
  'risk-rules': { kind: 'history', show: ['content'] },
  'risk-training': { kind: 'board', show: ['person', 'agency'] },
  'risk-meetings': { kind: 'history', show: ['attendees', 'content'] },
  'risk-assessments': { kind: 'risks' },
  'risk-actions': { kind: 'board', show: ['before', 'after'] },
  'risk-share': { kind: 'history', show: ['method', 'attendees'] },
  tbm: { kind: 'week' },
  'tbm-topics': { kind: 'shelves', by: 'category', show: ['weekday', 'hazard'] },
  patrol: { kind: 'month' },
  'equipment-checks': { kind: 'clock', how: '점검' },
  'near-miss': { kind: 'board', show: ['place', 'on'] },
  protective: { kind: 'shelves', by: 'type', show: ['person', 'amount_text', 'on'] },
  emergency: { kind: 'shelves', by: 'type', show: ['steps'] },
  opinions: { kind: 'board', show: ['type', 'person'] },
  contractors: { kind: 'contacts', lines: ['work', 'place', 'person'], call: 'phone' },
  'work-safety': { kind: 'shelves', by: 'type', show: ['content'] },
  'safety-budget': { kind: 'totals', amount: 'budget', by: 'type', spent: 'spent' },
  'safety-review': { kind: 'history', show: ['period', 'person', 'content'] },
  'training-files': { kind: 'shelves', by: 'course', show: ['on'] },
  'work-environment': { kind: 'clock', how: '측정' },
  'health-checks': { kind: 'clock', how: '검진' },
  musculoskeletal: { kind: 'clock', how: '조사' },
  msds: { kind: 'shelves', by: 'place', show: ['use', 'posted'] },
  'env-manager': { kind: 'contacts', lines: ['type', 'on', 'agency'] },
  'air-facility': { kind: 'history', show: ['agency', 'number'] },
  'air-log': { kind: 'month' },
  'air-measure': { kind: 'clock', how: '측정' },
  greenlink: { kind: 'month' },
  filters: { kind: 'clock', how: '교체' },
  waste: { kind: 'history', show: ['partner', 'amount_text'] },
  equipment: { kind: 'tiles' },
  inspections: { kind: 'clock', how: '검사' },
  maintenance: { kind: 'history', show: ['partner', 'cost'] },
  'fire-electric': { kind: 'clock', how: '점검' },
  'repair-changes': { kind: 'history', show: ['agency', 'on'] },
  technicians: { kind: 'contacts', lines: ['type', 'license', 'acquired_on'] },
  partners: { kind: 'contacts', lines: ['person', 'email', 'address'], call: 'phone' },
  insurers: { kind: 'contacts', lines: ['type', 'person', 'fax'], call: 'phone' },
  customers: { kind: 'contacts', lines: ['car_no', 'car', 'visited'], call: 'phone' },
  leads: { kind: 'board', by: 'outcome', columns: ['상담 중', '입고', '취소'], blank: '새 문의', show: ['route', 'person'] },
  supplies: { kind: 'shelves', by: 'place', show: ['type', 'amount_text'] },
  vehicles: { kind: 'slots' },
  'car-care': { kind: 'history', show: ['type', 'partner'] },
  postings: { kind: 'shelves', by: 'type', show: ['place', 'on'] },
  notices: { kind: 'board', show: ['target'] },
  promo: { kind: 'papers' },
  channels: { kind: 'month' },
};
