// 사이드바 메뉴 정의. 근거: docs/PLAN.md §2.2
// status: 'ready' 구현됨 · 'soon' 준비중(회색 + "준비중" 뱃지)

export type MenuStatus = 'ready' | 'soon';

export type MenuItem = {
  id: string;
  label: string;
  href: string;
  status: MenuStatus;
};

export type MenuGroup = {
  id: string;
  label: string;
  items: MenuItem[];
};

export const topMenu: MenuItem[] = [
  { id: 'home', label: '홈', href: '/', status: 'ready' },
  { id: 'tasks', label: '할 일', href: '/soon/tasks', status: 'soon' },
  { id: 'calendar', label: '일정', href: '/soon/calendar', status: 'soon' },
  { id: 'documents', label: '문서함', href: '/soon/documents', status: 'soon' },
];

export const bottomMenu: MenuItem[] = [
  { id: 'settings', label: '설정', href: '/soon/settings', status: 'soon' },
];

const soon = (id: string, label: string, group: string): MenuItem => ({
  id,
  label,
  href: `/soon/${group}-${id}`,
  status: 'soon',
});

export const menuGroups: MenuGroup[] = [
  { id: 'management', label: '경영관리', items: ['경영현황', '사업계획', '경영보고', '업무분장'].map((l, i) => soon(`m${i}`, l, 'management')) },
  { id: 'corp', label: '법인관리', items: [{ id: 'corp-profile', label: '법인정보', href: '/soon/corp-profile', status: 'soon' as const }, ...['주주', '임원', '정관', '등기', '주주총회'].map((l, i) => soon(`c${i}`, l, 'corp'))] },
  { id: 'accounting', label: '회계재무', items: ['매입', '매출', '지출', '자금', '세금', '결산', '고정비'].map((l, i) => soon(`a${i}`, l, 'accounting')) },
  { id: 'hr', label: '인사급여', items: ['직원', '입퇴사', '근로계약', '근태', '연차', '급여', '퇴직금'].map((l, i) => soon(`h${i}`, l, 'hr')) },
  { id: 'legal', label: '계약법률', items: ['계약서', '임대차', '분쟁', '소송', '법률자문'].map((l, i) => soon(`l${i}`, l, 'legal')) },
  { id: 'business', label: '사업관리', items: ['사업자등록', '인허가', '사업장 이전', '신축'].map((l, i) => soon(`b${i}`, l, 'business')) },
  { id: 'auto-repair', label: '자동차정비사업', items: ['정비업 등록', '정비책임자', '기술인력', '정도검사'].map((l, i) => soon(`r${i}`, l, 'auto-repair')) },
  { id: 'safety', label: '안전보건관리', items: ['위험성평가', 'TBM', '산업재해', '건강진단', '안전점검'].map((l, i) => soon(`s${i}`, l, 'safety')) },
  { id: 'training', label: '교육관리', items: ['법정의무교육', '신규교육', '정기교육', '특별교육'].map((l, i) => soon(`t${i}`, l, 'training')) },
  { id: 'environment', label: '환경관리', items: ['대기배출시설', '자가측정', '환경기술인', '폐기물'].map((l, i) => soon(`e${i}`, l, 'environment')) },
  { id: 'facility', label: '시설장비관리', items: ['리프트', '지게차', '압력용기', '도장부스', '소방', '전기'].map((l, i) => soon(`f${i}`, l, 'facility')) },
  { id: 'vendor', label: '거래처관리', items: ['거래업체', '담당자', '명함', '계약', '연락처'].map((l, i) => soon(`v${i}`, l, 'vendor')) },
  { id: 'customer', label: '고객관리', items: ['고객정보', '고객문의', '민원', '재방문관리'].map((l, i) => soon(`k${i}`, l, 'customer')) },
  { id: 'general', label: '총무관리', items: ['비품', '소모품', '주차등록', '우편', '공문'].map((l, i) => soon(`g${i}`, l, 'general')) },
  { id: 'pr', label: '회사홍보', items: ['홈페이지', '블로그', 'SNS', '브랜드', '광고'].map((l, i) => soon(`p${i}`, l, 'pr')) },
];

export function findMenuItem(id: string): MenuItem | undefined {
  return [...topMenu, ...bottomMenu, ...menuGroups.flatMap((g) => g.items)].find((m) => m.id === id);
}
