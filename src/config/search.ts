// 전체 검색에 나오는 화면. 메뉴 이름과 달라도 찾을 수 있게 관련 낱말을 함께 적는다.
import { allMenuItems, menuGroups, settingsGroup, visibleItems } from '@/config/menu';
import type { Role } from '@/lib/roles';

export type SearchKind = '화면' | '문서 작성' | '직원' | '문서' | '할 일';
export type SearchHit = { kind: SearchKind; label: string; sub?: string; href: string; /** 화면에 보이지 않지만 함께 찾는 낱말 */ words?: string };

/** 메뉴 id별 관련 낱말. */
const WORDS: Record<string, string> = {
  tasks: '일정 달력 캘린더 약속 회의 업무 마감 우선순위 위험도 기한 투두',
  documents: '증명서 양식 발행 인쇄 재직증명서 퇴직증명서 위임장 사용인감계 공문 확인서 주주명부 환경기술인 임명장',
  'corp-profile': '회사정보 사업자번호 법인번호 등록번호 대표자 주소 전화 상호',
  'corp-papers': '정관 보기 인쇄 사업자등록증 법인등기부등본 등기사항증명서 등록증 법인 필수서류',
  'repair-license': '자동차정비업 등록 허가증',
  'corp-brand': '로고 도장 직인 인감 브랜드',
  'corp-bank': '계좌번호 통장 은행',
  employees: '사원 명단 인사 입사 퇴사 입퇴사 근로계약서 사직서 급여 퇴직금 중간정산 연락처 부서 직위 엑셀',
  leave: '휴가 월차 반차 조기퇴근 결근 지각 조퇴 외출 휴일근무 출근 공가 근태 월별 기록 배정',
  accidents: '산재 사고 재해 부상 산업재해조사표 요양급여 휴업 중대재해',
  sites: '지점 정비소 주소',
  'training-status': '법정의무교육 정기교육 신규교육 특별교육 안전보건교육 산업안전 성희롱 예방교육 장애인 인식개선 개인정보 퇴직연금 괴롭힘 관리감독자 채용 시 MSDS 이수 미이수 환경기술인',
  'training-plan': '1년치 교육일정표 교육계획서 월별 교육 계획 연간계획 환경기술인',
  'training-sessions': '교육일지 참석자 서명부 출석 수료증 법정교육',
  'training-settings': '현장직 사무직 구분 관리감독자 지정일 교육 시간 주기',
  'settings-users': '계정 권한 관리자 로그인',
  'settings-audit': '이력 로그 수정 기록',
};
/** 메뉴에는 없지만 자주 찾는 화면. */
const EXTRA: (SearchHit & { roles?: readonly Role[] })[] = [
  { kind: '화면', label: '남은 연차', sub: '인사급여 › 연차·근태', href: '/hr/leave/balance', words: '잔여 부여 이월 조정 월차 휴가 일수' },
  { kind: '화면', label: '공휴일·기준', sub: '인사급여 › 연차·근태', href: '/hr/leave/settings', words: '휴일 임시공휴일 차감 조기퇴근 0.25', roles: ['admin'] },
  { kind: '화면', label: '할 일 추가', sub: '할 일·일정', href: '/tasks?new', words: '업무 등록', roles: ['admin'] },
  { kind: '화면', label: '일정 추가', sub: '할 일·일정', href: '/tasks?new=event', words: '달력 약속 회의 방문', roles: ['admin'] },
  { kind: '화면', label: '교육 기록하기', sub: '자동차정비사업 › 교육관리', href: '/training/sessions?new', words: '교육 등록 예정 안전보건교육 법정의무교육', roles: ['admin'] },
  { kind: '화면', label: '직원 추가', sub: '인사급여 › 직원', href: '/hr/employees?mode=new', words: '사원 입사 등록', roles: ['admin'] },
  { kind: '화면', label: '직원 엑셀로 등록', sub: '인사급여 › 직원', href: '/hr/employees?mode=import', words: '사원 일괄 업로드', roles: ['admin'] },
];

export function screenHits(role: Role): SearchHit[] {
  const parent = new Map([...menuGroups, settingsGroup].flatMap((g) => g.items.map((i) => [i.id, i.section ? `${g.label} › ${i.section}` : g.label] as const)));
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
