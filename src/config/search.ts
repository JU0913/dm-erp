// 전체 검색에 나오는 화면. 메뉴 이름과 달라도 찾을 수 있게 관련 낱말을 함께 적는다.
import { allMenuItems, menuGroups, settingsGroup, visibleItems } from '@/config/menu';
import type { Role } from '@/lib/roles';

export type SearchKind = '화면' | '문서 작성' | '직원' | '문서' | '할 일';
export type SearchHit = { kind: SearchKind; label: string; sub?: string; href: string; /** 화면에 보이지 않지만 함께 찾는 낱말 */ words?: string };

/** 메뉴 id별 관련 낱말. */
const WORDS: Record<string, string> = {
  tasks: '업무 마감 우선순위 위험도 기한 투두',
  documents: '증명서 양식 발행 인쇄 재직증명서 퇴직증명서 위임장 사용인감계 공문 확인서 주주명부',
  'corp-profile': '회사정보 사업자번호 법인번호 등록번호 대표자 주소 전화 상호',
  'corp-brand': '로고 도장 직인 인감 브랜드',
  'corp-bank': '계좌번호 통장 은행',
  employees: '사원 명단 인사 입사 퇴사 급여 연락처 부서 직위 엑셀',
  leave: '휴가 월차 반차 조기퇴근 결근 공가 근태 월별 기록 배정',
  sites: '지점 정비소 주소',
  letters: '공문서',
  'settings-users': '계정 권한 관리자 로그인',
  'settings-audit': '이력 로그 수정 기록',
};
/** 메뉴에는 없지만 자주 찾는 화면. */
const EXTRA: (SearchHit & { roles?: readonly Role[] })[] = [
  { kind: '화면', label: '남은 연차', sub: '인사급여 › 연차', href: '/hr/leave/balance', words: '잔여 부여 이월 조정 월차 휴가 일수' },
  { kind: '화면', label: '공휴일·기준', sub: '인사급여 › 연차', href: '/hr/leave/settings', words: '휴일 임시공휴일 차감 조기퇴근 0.25', roles: ['admin'] },
  { kind: '화면', label: '할 일 추가', sub: '할 일', href: '/tasks?new', words: '업무 등록', roles: ['admin'] },
  { kind: '화면', label: '직원 추가', sub: '인사급여 › 직원', href: '/hr/employees?mode=new', words: '사원 입사 등록', roles: ['admin'] },
  { kind: '화면', label: '직원 엑셀로 등록', sub: '인사급여 › 직원', href: '/hr/employees?mode=import', words: '사원 일괄 업로드', roles: ['admin'] },
];

export function screenHits(role: Role): SearchHit[] {
  const parent = new Map([...menuGroups, settingsGroup].flatMap((g) => g.items.map((i) => [i.id, g.label] as const)));
  const items = visibleItems(allMenuItems, role);
  const toHit = (i: (typeof items)[number]): SearchHit => ({
    kind: '화면', label: i.label, sub: [parent.get(i.id), i.status === 'soon' && '준비중'].filter(Boolean).join(' · ') || undefined, href: i.href, words: WORDS[i.id],
  });
  return [
    ...items.filter((i) => i.status === 'ready').map(toHit),
    ...EXTRA.filter((e) => !e.roles || e.roles.includes(role)).map(({ kind, label, sub, href, words }) => ({ kind, label, sub, href, words })),
    ...items.filter((i) => i.status === 'soon').map(toHit),
  ];
}
