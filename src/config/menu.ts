// 사이드바 메뉴 정의. 근거: docs/PLAN.md §2.2
// status: 'ready' 구현됨 · 'soon' 준비중. 준비중은 맨 아래 '준비중 메뉴'에 모아 보여주고, 만들면 제자리에 나온다.
// roles: 메뉴를 볼 수 있는 역할. 없으면 전원. 화면에서 숨기는 용도이고, 실제 차단은 페이지와 RLS에서 한다.
import type { Role } from '@/lib/roles';

export type MenuItem = {
  id: string;
  label: string;
  href: string;
  status: 'ready' | 'soon';
  roles?: readonly Role[];
  /** 큰 메뉴 안의 작은 제목. */
  section?: string;
};

export type MenuGroup = { id: string; label: string; items: MenuItem[] };

const ready = (id: string, label: string, href: string, roles?: readonly Role[]): MenuItem => ({ id, label, href, status: 'ready', roles });
const ADMIN = ['admin'] as const;

/** 글자만 적으면 준비중 메뉴가 된다. */
const items = (id: string, list: (string | MenuItem)[], section?: string): MenuItem[] =>
  list.map((item, i) => (typeof item === 'string' ? { id: `${id}-${i + 1}`, label: item, href: `/soon/${id}-${i + 1}`, status: 'soon' as const, section } : { ...item, section }));

export const topMenu: MenuItem[] = [
  ready('home', '홈', '/'),
  ready('tasks', '할 일·일정', '/tasks', ADMIN),
  ready('documents', '문서함', '/documents'),
];

/** 자주 쓰는 것이 위로 온다. */
export const menuGroups: MenuGroup[] = [
  { id: 'hr', label: '인사급여', items: items('hr', [ready('leave', '연차·근태', '/hr/leave'), ready('employees', '직원', '/hr/employees')]) },
  {
    id: 'auto-repair', label: '자동차정비사업', items: [
      ...items('training', [
        ready('training-status', '교육 현황', '/training', ADMIN), ready('training-plan', '연간 일정표', '/training/plan', ADMIN),
        ready('training-sessions', '교육 기록', '/training/sessions', ADMIN), ready('training-settings', '교육 대상·기준', '/training/settings', ADMIN),
      ], '교육관리'),
      ...items('safety', [ready('accidents', '산업재해', '/safety/accidents', ADMIN), '위험성평가·TBM', '건강진단', '안전점검'], '안전보건관리'),
      ...items('environment', ['배출시설·자가측정', '환경기술인', '폐기물'], '환경관리'),
      ...items('facility', ['검사 일정', '장비 목록'], '시설·검사'),
      ...items('repair', [ready('repair-license', '정비업 등록증', '/corp/papers?kind=repair', ADMIN), '정비책임자·기술인력'], '등록·인력'),
    ],
  },
  {
    id: 'company', label: '회사관리', items: items('company', [
      ready('corp-profile', '법인정보', '/corp/profile'), ready('corp-papers', '정관·법인서류', '/corp/papers', ADMIN), ready('sites', '사업장', '/business/sites'), ready('corp-bank', '계좌', '/corp/bank-accounts', ['admin', 'manager']),
      ready('corp-brand', '로고·브랜드', '/corp/brand', ADMIN), '주주·임원·등기', '인허가', '계약·소송',
    ]),
  },
  { id: 'accounting', label: '회계재무', items: items('accounting', ['매입·매출', '지출·고정비', '세금', '자금·결산']) },
  { id: 'partner', label: '거래처·고객', items: items('partner', ['거래처', '고객']) },
  { id: 'general', label: '총무·홍보', items: items('general', ['비품·소모품', '주차등록', '홍보']) },
];

export const settingsGroup: MenuGroup = {
  id: 'settings',
  label: '설정',
  items: [ready('settings-users', '사용자·권한', '/settings/users', ADMIN), ready('settings-audit', '변경 기록', '/settings/audit', ADMIN)],
};

export const readyGroups: MenuGroup[] = menuGroups.map((g) => ({ ...g, items: g.items.filter((i) => i.status === 'ready') })).filter((g) => g.items.length > 0);
/** 아직 만들지 않은 메뉴를 한데 모은 것. */
export const soonGroup: MenuGroup = {
  id: 'soon', label: '준비중 메뉴',
  items: menuGroups.flatMap((g) => g.items.filter((i) => i.status === 'soon').map((i) => ({ ...i, section: i.section ?? g.label }))),
};

export const allMenuItems: MenuItem[] = [...topMenu, ...menuGroups.flatMap((g) => g.items), ...settingsGroup.items];

export function visibleItems(items: MenuItem[], role: Role): MenuItem[] {
  return items.filter((item) => !item.roles || item.roles.includes(role));
}
