// 전체 검색에 나오는 화면. 메뉴 이름과 달라도 찾을 수 있게 관련 낱말을 함께 적는다.
import { AREAS, allMenuItems, areaPath, deptPath, findArea, menuGroups, visibleItems } from '@/config/menu';
import { findRegister } from '@/config/registers';
import type { Role } from '@/lib/roles';

export type SearchKind = '화면' | '문서 작성' | '직원' | '문서' | '할 일' | '관리대장';
export type SearchHit = { kind: SearchKind; label: string; sub?: string; href: string; /** 화면에 보이지 않지만 함께 찾는 낱말 */ words?: string };

/** 메뉴 id별 관련 낱말. */
const WORDS: Record<string, string> = {
  tasks: '일정 달력 캘린더 약속 회의 업무 마감 우선순위 위험도 기한 투두',
  documents: '증명서 양식 발행 인쇄 재직증명서 퇴직증명서 위임장 사용인감계 공문 확인서 주주명부 환경기술인 임명장',
  'corp-profile': '회사정보 사업자번호 법인번호 등록번호 대표자 주소 전화 상호',
  'corp-papers': '정관 보기 인쇄 사업자등록증 법인등기부등본 등기사항증명서 등록증 법인 필수서류',
  'hr-papers': '근로계약서 사직서 입사 퇴사 계약직 만료 교부',
  'hr-pay': '월급 연봉 기본급 고정연장수당 급여대장 퇴직금 중간정산 급여계좌',
  'corp-brand': '로고 도장 직인 인감 브랜드',
  bankbooks: '통장사본 인쇄 통장 표지 계좌개설확인서',
  'corp-bank': '계좌번호 통장 은행',
  receipts: '영수증 납부 내역 스캔본 증빙 원천세 지방소득세 부가세 법인세 4대보험 지출 사진',
  'car-board': '법인차 회사차 자동차보험 보험 가입 만기 갱신 오일 교환 타이어 배터리 수리 정비 검사 주행거리 관리내역',
  employees: '사원 명단 인사 입사 퇴사 입퇴사 근로계약서 사직서 급여 퇴직금 중간정산 연락처 부서 직위 엑셀',
  leave: '휴가 월차 반차 조기퇴근 결근 지각 조퇴 외출 휴일근무 출근 공가 근태 월별 기록 배정',
  'safety-policy-main': '안전보건 경영방침 방침 안전보건방침 AI 고치기 게시',
  'safety-goals': '안전보건 목표 자동 설정 달성',
  'safety-goal-plan': '안전보건활동 목표 세부추진계획 분기 성과지표 달성율 실적 별지 3',
  'tbm-topics': 'TBM 주제 모음 요일 회의 주제',
  'safety-plan': '안전보건 연간 운영계획 법정 일정',
  'safety-org': '안전보건 조직도 업무분장 담당자 관리감독자 지정 다이어그램',
  'risk-board': '위험성평가 사전준비 유해위험요인 위험성 결정 개선대책 공유 기록 보존 5단계',
  accidents: '산재 사고 재해 부상 산업재해조사표 요양급여 휴업 중대재해',
  sites: '지점 정비소 주소',
  'training-status': '법정의무교육 정기교육 신규교육 특별교육 안전보건교육 산업안전 성희롱 예방교육 장애인 인식개선 개인정보 퇴직연금 괴롭힘 관리감독자 채용 시 MSDS 이수 미이수 환경기술인',
  'training-plan': '1년치 교육일정표 교육계획서 월별 교육 계획 연간계획 환경기술인',
  'training-sessions': '교육일지 참석자 서명부 출석 수료증 법정교육',
  'training-settings': '현장직 사무직 구분 관리감독자 지정일 교육 시간 주기',
  'training-proofs': '교육 사진 서명본 수료증 강의자료 발송내역 실시확인서 퇴직연금 파일',
  'check-board': '정도검사 압력용기 콤프레샤 리프트 전기 소방 자가측정 그린링크 필터 활성탄 작업환경측정 일반건강진단 특수건강진단 배치전 차기 검사일 현황판',
  musculoskeletal: '근골격계질환 부담작업 증상조사표 REBA 체크리스트 유해요인조사표 개선의견 3년 정기조사 교육지원보고서',
  'hr-links': 'C드라이브 구글드라이브 근로자명부 근로계약서 비상연락망 급여대장 급여명세서 연차관리대장 개인별 인사기록 링크 바로가기',
  technicians: '자동차정비기능사 자격증 정비책임자 선임 해임 신고 조합 구청',
  'settings-users': '계정 권한 관리자 로그인',
  'settings-audit': '이력 로그 수정 기록',
};
/** 메뉴에는 없지만 자주 찾는 화면. */
const EXTRA: (SearchHit & { roles?: readonly Role[] })[] = [
  { kind: '화면', label: '남은 연차', sub: '인사·노무관리 › 근태·연차·휴가', href: '/hr/leave/balance', words: '잔여 부여 이월 조정 월차 휴가 일수' },
  { kind: '화면', label: '공휴일·기준', sub: '인사·노무관리 › 근태·연차·휴가', href: '/hr/leave/settings', words: '휴일 임시공휴일 차감 조기퇴근 0.25', roles: ['admin'] },
  { kind: '화면', label: '할 일 추가', sub: '할 일·일정', href: '/tasks?new', words: '업무 등록', roles: ['admin'] },
  { kind: '화면', label: '사직서 양식', sub: '입사·퇴사·근로계약', href: '/print/resignation', words: '사직서 퇴사 퇴직 양식 인쇄', roles: ['admin'] },
  { kind: '화면', label: '구글 캘린더 연동', sub: '할 일·일정', href: '/tasks/calendar', words: '구글캘린더 가져오기 보내기 휴대폰 동기화', roles: ['admin'] },
  { kind: '화면', label: '일정 추가', sub: '할 일·일정', href: '/tasks?new=event', words: '달력 약속 회의 방문', roles: ['admin'] },
  { kind: '화면', label: '교육 기록하기', sub: '자동차정비사업 › 교육(담당자·직원)', href: '/training/sessions?new', words: '교육 등록 예정 안전보건교육 법정의무교육', roles: ['admin'] },
  { kind: '화면', label: '직원 추가', sub: '인사·노무관리 › 직원명부·인사정보', href: '/hr/employees?mode=new', words: '사원 입사 등록', roles: ['admin'] },
  { kind: '화면', label: '직원 엑셀로 등록', sub: '인사·노무관리 › 직원명부·인사정보', href: '/hr/employees?mode=import', words: '사원 일괄 업로드', roles: ['admin'] },
];

export function screenHits(role: Role): SearchHit[] {
  const items = visibleItems(allMenuItems, role);
  const toHit = (i: (typeof items)[number]): SearchHit => ({
    kind: '화면', label: i.label, sub: [i.group?.label, ...i.trail.map((t) => t.label)].filter(Boolean).join(' › ') || (i.status === 'soon' ? '준비중' : undefined), href: i.href,
    // 관리대장은 그 메뉴에 적는 칸 이름으로도 찾는다.
    words: [WORDS[i.id], ...(findRegister(i.id)?.fields.flatMap((f) => [f.label, ...(f.options ?? [])]) ?? [])].filter(Boolean).join(' '),
  });
  return [
    ...items.filter((i) => i.status === 'ready').map(toHit),
    ...EXTRA.filter((e) => !e.roles || e.roles.includes(role)).map(({ kind, label, sub, href, words }) => ({ kind, label, sub, href, words })),
    ...(role === 'admin' ? menuGroups.map((g): SearchHit => ({ kind: '화면', label: `${g.label} 현황`, href: deptPath(g.id), words: '현황판 대시보드 업무현황' })) : []),
    ...(role === 'admin' ? AREAS.map((id): SearchHit => ({ kind: '화면', label: findArea(id)!.node.label, sub: '자동차정비사업', href: areaPath(id), words: '메인 현황' })) : []),
    ...items.filter((i) => i.status === 'soon').map(toHit),
  ];
}
