// 사이드바 메뉴 정의. 근거: docs/PLAN.md §2.2 (2026-12-23 사용자 개편 요청)
// 큰 메뉴를 누르면 그 업무의 현황판(/dept/…)이 열린다. 하위 메뉴는 기존 화면이거나 공통 관리대장(/work/…)이다.
// roles: 메뉴를 볼 수 있는 역할. 화면에서 숨기는 용도이고, 실제 차단은 페이지와 RLS에서 한다.
import { REGISTERS, registerPath, type RegisterKey } from '@/config/registers';
import type { Role } from '@/lib/roles';

export type MenuItem = {
  id: string; label: string; href: string; status: 'ready' | 'soon'; roles?: readonly Role[];
  /** 한 메뉴 안에서 탭으로 오가는 화면. 첫 탭이 메뉴의 주소다. */
  tabs?: MenuItem[];
  /** 다른 자리에 있는 화면을 한 번 더 보여주는 바로가기. */
  alias?: boolean;
};
export type MenuNode = MenuItem | { id: string; label: string; /** 폴더 이름을 누르면 열리는 메인화면. */ href?: string; nodes: MenuNode[] };
export type MenuGroup = { id: string; label: string; nodes: MenuNode[] };

const ADMIN = ['admin'] as const;
const ready = (id: string, label: string, href: string, roles?: readonly Role[]): MenuItem => ({ id, label, href, status: 'ready', roles });
/** 공통 관리대장 화면. */
const reg = (key: RegisterKey, label: string = REGISTERS[key].label): MenuItem => ready(key, label, registerPath(key), ADMIN);
const tabs = (label: string, ...list: MenuItem[]): MenuItem => ({ ...list[0], id: `${list[0].id}-menu`, label, tabs: list });
const folder = (id: string, label: string, ...nodes: MenuNode[]): MenuNode => ({ id, label, nodes });
export const areaPath = (id: string) => `/area/${id}`;
/** 메인화면이 있는 폴더. */
const area = (id: string, label: string, ...nodes: MenuNode[]): MenuNode => ({ id, label, href: areaPath(id), nodes });

export const topMenu: MenuItem[] = [ready('home', '홈', '/'), ready('tasks', '할 일·일정', '/tasks', ADMIN)];
export const bottomMenu: MenuItem[] = [ready('documents', '문서보관함', '/documents'), { ...ready('ai', 'AI 비서', '/ai', ADMIN), status: 'soon' }];

export const menuGroups: MenuGroup[] = [
  { id: 'legal', label: '법인·법무관리', nodes: [
    tabs('법인정보·사업장', ready('corp-profile', '법인정보', '/corp/profile'), ready('sites', '사업장', '/business/sites')),
    tabs('주주·임원·등기', reg('shareholders'), reg('officers'), reg('registry-changes')),
    tabs('정관·주주총회·이사회', ready('corp-papers', '정관·법인서류', '/corp/papers', ADMIN), reg('meetings')),
    tabs('계약·법률분쟁', reg('contracts'), reg('disputes')),
    reg('permits'),
  ] },
  { id: 'hr', label: '인사·노무관리', nodes: [
    ready('employees', '직원명부·인사정보', '/hr/employees'),
    ready('hr-papers', '입사·퇴사·근로계약', '/hr/papers', ADMIN),
    ready('leave', '근태·연차·휴가', '/hr/leave'),
    ready('hr-pay', '급여·수당·퇴직금', '/hr/pay', ADMIN),
    reg('insurance'),
    ready('hr-links', '개인정보 서류', '/hr/links', ADMIN),
    { ...ready('hr-training', '법정의무교육 현황', '/training', ADMIN), alias: true },
  ] },
  { id: 'finance', label: '재무·회계관리', nodes: [
    tabs('계좌·카드·대출', ready('corp-bank', '계좌', '/corp/bank-accounts', ['admin', 'manager']), ready('bankbooks', '통장사본', '/corp/bankbooks', ADMIN), reg('cards'), reg('loans')),
    reg('sales'),
    tabs('지출·고정비', reg('expenses'), reg('fixed-costs')),
    reg('taxes'), ready('receipts', '납부 영수증·증빙', '/finance/receipts', ADMIN), reg('director-money'), reg('closing'),
  ] },
  { id: 'repair', label: '자동차정비사업', nodes: [
    ready('check-board', '검사·점검 통합현황', '/checks', ADMIN),
    area('safety', '안전보건관리',
      tabs('목표·경영방침', ready('safety-policy-main', '경영방침', '/safety/policy', ADMIN), ready('safety-goals', '목표', '/safety/goals', ADMIN), ready('safety-goal-plan', '세부추진계획', '/safety/goals/plan', ADMIN), ready('safety-plan', '연간계획', '/safety/plan', ADMIN), reg('safety-budget', '예산'), reg('safety-policy', '서류 보관')),
      ready('safety-org', '조직도·업무분장', '/safety/org', ADMIN),
      tabs('안전점검·TBM', reg('tbm'), reg('tbm-topics'), reg('patrol'), reg('equipment-checks'), reg('protective')),
      { ...folder('training', '교육(담당자·직원)',
        tabs('직원교육 현황·기록', ready('training-status', '교육 현황', '/training', ADMIN), ready('training-sessions', '교육 기록', '/training/sessions', ADMIN)),
        reg('risk-training', '위험성평가 담당자 교육'),
        ready('training-plan', '연간 교육일정표', '/training/plan', ADMIN), ready('training-settings', '교육대상·기준', '/training/settings', ADMIN),
        tabs('교육자료·증빙', ready('training-proofs', '교육자료·증빙', '/training/files', ADMIN), reg('training-files'))), href: '/training' },
      { ...folder('risk', '위험성평가', ready('risk-board', '전체 단계', '/safety/risk', ADMIN), reg('risk-rules', '1. 사전준비(실시규정)'), reg('risk-assessments', '2. 유해·위험요인 파악'), reg('risk-meetings', '3. 위험성 결정(평가회의)'), reg('risk-actions', '4. 개선대책 수립·이행'), reg('risk-share', '5. 결과 공유·기록 보존')), href: '/safety/risk' },
      folder('health', '건강·보건관리', reg('health-checks'), reg('work-environment'), reg('musculoskeletal'), reg('msds', 'MSDS·유해물질 관리')),
      tabs('사고·비상대응', ready('accidents', '산업재해', '/safety/accidents', ADMIN), reg('near-miss'), reg('emergency')),
      tabs('의견청취·외주관리', reg('opinions'), reg('contractors'), reg('work-safety')),
      reg('safety-review', '이행점검·개선')),
    area('environment', '환경관리', reg('env-manager', '환경기술인·법정교육'), reg('air-facility'), reg('air-log'), reg('air-measure'), reg('greenlink'), reg('filters'), reg('waste')),
    area('facility', '시설·설비·법정검사', reg('equipment'), reg('inspections'), reg('maintenance'), reg('fire-electric')),
    area('license', '정비업 인허가', reg('repair-changes'), reg('technicians')),
  ] },
  { id: 'partner', label: '거래처·고객관리', nodes: [reg('partners'), reg('insurers'), reg('customers'), reg('leads', '영업·고객유입 현황')] },
  { id: 'general', label: '총무·홍보관리', nodes: [
    reg('supplies'), tabs('주차·차량관리', reg('vehicles', '차량 목록'), ready('car-board', '법인차량 관리', '/work/vehicles/care', ADMIN), ready('parking', '주차증 신청서', '/work/vehicles/parking', ADMIN), reg('car-care', '법인차량 전체 내역')),
    tabs('게시·비치 서류', ready('posting-board', '게시 현황', '/postings', ADMIN), reg('postings', '전체 목록')), reg('notices'),
    tabs('로고·브랜드·홍보물', ready('corp-brand', '로고·브랜드', '/corp/brand', ADMIN), reg('promo')),
    reg('channels'),
  ] },
];
export const settingsGroup: MenuGroup = {
  id: 'settings', label: '환경설정',
  nodes: [ready('settings-users', '사용자·권한', '/settings/users', ADMIN), ready('settings-audit', '변경 기록', '/settings/audit', ADMIN)],
};

export const deptPath = (id: string) => `/dept/${id}`;
export const AREAS = ['safety', 'environment', 'facility', 'license'] as const;
export const isFolder = (node: MenuNode): node is Extract<MenuNode, { nodes: MenuNode[] }> => 'nodes' in node;
export const canSee = (item: MenuItem, role: Role) => !item.roles || item.roles.includes(role);
/** 볼 수 있는 메뉴만 남긴다. 빈 폴더는 없앤다. */
export const visibleNodes = (nodes: MenuNode[], role: Role): MenuNode[] => nodes.flatMap((node): MenuNode[] => {
  if (isFolder(node)) { const inner = visibleNodes(node.nodes, role); return inner.length ? [{ ...node, nodes: inner }] : []; }
  if (!node.tabs) return canSee(node, role) ? [node] : [];
  const list = node.tabs.filter((t) => canSee(t, role));
  return list.length ? [{ ...node, href: list[0].href, tabs: list }] : [];
});

/** 메뉴에 있는 화면 하나와, 그 화면까지 가는 길. */
export type Screen = MenuItem & { group: MenuGroup | null; trail: { id: string; label: string; href?: string }[]; menu: MenuItem };
const walk = (group: MenuGroup, nodes: MenuNode[], trail: Screen['trail']): Screen[] => nodes.flatMap((node): Screen[] => {
  if (isFolder(node)) return walk(group, node.nodes, [...trail, { id: node.id, label: node.label, href: node.href }]);
  if (node.alias) return [];
  return (node.tabs ?? [node]).map((tab) => ({ ...tab, group, menu: node, trail: node.tabs ? [...trail, { id: node.id, label: node.label, href: node.href }] : trail }));
});
const alone = (item: MenuItem): Screen => ({ ...item, group: null, trail: [], menu: item });
export const allMenuItems: Screen[] = [
  ...topMenu.map(alone), ...[...menuGroups, settingsGroup].flatMap((g) => walk(g, g.nodes, [])), ...bottomMenu.map(alone),
];
export const visibleItems = <T extends MenuItem>(items: T[], role: Role): T[] => items.filter((item) => canSee(item, role));
/** 지금 주소에 가장 잘 맞는 화면. */
export const findScreen = (pathname: string): Screen | undefined => allMenuItems
  .filter((s) => (s.href === '/' ? pathname === '/' : pathname === s.href || pathname.startsWith(`${s.href}/`)))
  .sort((a, b) => b.href.length - a.href.length)[0];
export const registerScreen = (key: string) => allMenuItems.find((s) => s.href === registerPath(key));
/** 큰 메뉴에 들어 있는 관리대장. */
export const registersOf = (groupId: string): RegisterKey[] => allMenuItems.filter((s) => s.group?.id === groupId && s.id in REGISTERS).map((s) => s.id as RegisterKey);
/** 메인화면이 있는 폴더에 들어 있는 화면들. */
export const screensOf = (areaId: string) => allMenuItems.filter((s) => s.trail.some((t) => t.id === areaId));
/** 폴더를 찾아 그 위의 폴더까지 알려준다. */
export function findArea(id: string): { group: MenuGroup; node: Extract<MenuNode, { nodes: MenuNode[] }> } | undefined {
  for (const group of menuGroups) for (const node of group.nodes) if (isFolder(node) && node.id === id && node.href === areaPath(id)) return { group, node };
  return undefined;
}
