// 사이드바 메뉴 정의. 근거: docs/PLAN.md §2.2
// status: 'ready' 구현됨 · 'soon' 준비중(회색 + "준비중" 뱃지)
// roles: 메뉴를 볼 수 있는 역할. 없으면 전원. 화면에서 숨기는 용도이고, 실제 차단은 페이지와 RLS에서 한다.
import type { Role } from '@/lib/roles';

export type MenuItem = {
  id: string;
  label: string;
  href: string;
  status: 'ready' | 'soon';
  roles?: readonly Role[];
};

export type MenuGroup = { id: string; label: string; items: MenuItem[] };

const soon = (id: string, label: string): MenuItem => ({ id, label, href: `/soon/${id}`, status: 'soon' });

const soonGroup = (id: string, label: string, items: string[]): MenuGroup => ({
  id,
  label,
  items: items.map((item, i) => soon(`${id}-${i + 1}`, item)),
});

export const topMenu: MenuItem[] = [
  { id: 'home', label: '홈', href: '/', status: 'ready' },
  soon('tasks', '할 일'),
  soon('calendar', '일정'),
  soon('documents', '문서함'),
];

export const menuGroups: MenuGroup[] = [
  soonGroup('management', '경영관리', ['경영현황', '사업계획', '경영보고', '업무분장']),
  soonGroup('corp', '법인관리', ['법인정보', '주주', '임원', '정관', '등기', '주주총회']),
  soonGroup('accounting', '회계재무', ['매입', '매출', '지출', '자금', '세금', '결산', '고정비']),
  soonGroup('hr', '인사급여', ['직원', '입퇴사', '근로계약', '근태', '연차', '급여', '퇴직금']),
  soonGroup('legal', '계약법률', ['계약서', '임대차', '분쟁', '소송', '법률자문']),
  soonGroup('business', '사업관리', ['사업자등록', '인허가', '사업장 이전', '신축']),
  soonGroup('auto-repair', '자동차정비사업', ['정비업 등록', '정비책임자', '기술인력', '정도검사']),
  soonGroup('safety', '안전보건관리', ['위험성평가', 'TBM', '산업재해', '건강진단', '안전점검']),
  soonGroup('training', '교육관리', ['법정의무교육', '신규교육', '정기교육', '특별교육']),
  soonGroup('environment', '환경관리', ['대기배출시설', '자가측정', '환경기술인', '폐기물']),
  soonGroup('facility', '시설장비관리', ['리프트', '지게차', '압력용기', '도장부스', '소방', '전기']),
  soonGroup('vendor', '거래처관리', ['거래업체', '담당자', '명함', '계약', '연락처']),
  soonGroup('customer', '고객관리', ['고객정보', '고객문의', '민원', '재방문관리']),
  soonGroup('general', '총무관리', ['비품', '소모품', '주차등록', '우편', '공문']),
  soonGroup('pr', '회사홍보', ['홈페이지', '블로그', 'SNS', '브랜드', '광고']),
];

export const settingsGroup: MenuGroup = {
  id: 'settings',
  label: '설정',
  items: [
    { id: 'settings-users', label: '사용자·권한', href: '/settings/users', status: 'ready', roles: ['admin'] },
    { id: 'settings-audit', label: '변경 기록', href: '/settings/audit', status: 'ready', roles: ['admin'] },
  ],
};

export const allMenuItems: MenuItem[] = [
  ...topMenu,
  ...menuGroups.flatMap((g) => g.items),
  ...settingsGroup.items,
];

export function visibleItems(items: MenuItem[], role: Role): MenuItem[] {
  return items.filter((item) => !item.roles || item.roles.includes(role));
}
