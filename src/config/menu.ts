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

const ready = (id: string, label: string, href: string, roles?: readonly Role[]): MenuItem => ({ id, label, href, status: 'ready', roles });

const group = (id: string, label: string, items: (string | MenuItem)[]): MenuGroup => ({
  id,
  label,
  items: items.map((item, i) => (typeof item === 'string' ? soon(`${id}-${i + 1}`, item) : item)),
});

export const topMenu: MenuItem[] = [
  ready('home', '홈', '/'),
  ready('tasks', '할 일', '/tasks', ['admin']),
  soon('calendar', '일정'),
  ready('documents', '문서함', '/documents'),
];

export const menuGroups: MenuGroup[] = [
  group('management', '경영관리', ['경영현황', '사업계획', '경영보고', '업무분장']),
  group('corp', '법인관리', [
    ready('corp-profile', '법인정보', '/corp/profile'),
    ready('corp-brand', '로고·브랜드', '/corp/brand', ['admin']),
    ready('corp-bank', '계좌', '/corp/bank-accounts', ['admin', 'manager']),
    '주주', '임원', '정관', '등기', '주주총회',
  ]),
  group('accounting', '회계재무', ['매입', '매출', '지출', '자금', '세금', '결산', '고정비']),
  group('hr', '인사급여', [ready('employees', '직원', '/hr/employees'), '입퇴사', '근로계약', '근태', ready('leave', '연차', '/hr/leave'), '급여', '퇴직금']),
  group('legal', '계약법률', ['계약서', '임대차', '분쟁', '소송', '법률자문']),
  group('business', '사업관리', ['사업자등록', '인허가', ready('sites', '사업장', '/business/sites'), '신축']),
  group('auto-repair', '자동차정비사업', ['정비업 등록', '정비책임자', '기술인력', '정도검사']),
  group('safety', '안전보건관리', ['위험성평가', 'TBM', ready('accidents', '산업재해', '/safety/accidents', ['admin']), '건강진단', '안전점검']),
  group('training', '교육관리', [
    ready('training-status', '교육 현황', '/training', ['admin']),
    ready('training-plan', '연간 일정표', '/training/plan', ['admin']),
    ready('training-sessions', '교육 기록', '/training/sessions', ['admin']),
    ready('training-settings', '교육 대상·기준', '/training/settings', ['admin']),
  ]),
  group('environment', '환경관리', ['대기배출시설', '자가측정', '환경기술인', '폐기물']),
  group('facility', '시설장비관리', ['리프트', '지게차', '압력용기', '도장부스', '소방', '전기']),
  group('vendor', '거래처관리', ['거래업체', '담당자', '명함', '계약', '연락처']),
  group('customer', '고객관리', ['고객정보', '고객문의', '민원', '재방문관리']),
  group('general', '총무관리', ['비품', '소모품', '주차등록', '우편', ready('letters', '공문', '/documents?template=official_letter')]),
  group('pr', '회사홍보', ['홈페이지', '블로그', 'SNS', '브랜드', '광고']),
];

export const settingsGroup: MenuGroup = {
  id: 'settings',
  label: '설정',
  items: [
    ready('settings-users', '사용자·권한', '/settings/users', ['admin']),
    ready('settings-audit', '변경 기록', '/settings/audit', ['admin']),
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
