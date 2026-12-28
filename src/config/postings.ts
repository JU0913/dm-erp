// 회사에 게시하거나 비치해야 하는 서류. 2026-12-28에 공식 자료로 확인한 것만 넣는다. 법이 바뀌면 문구와 CHECKED_ON을 함께 고친다.
import { law } from '@/config/sites';

export const CHECKED_ON = '2026-12-28';
export const POSTING_TYPES = ['항상 게시', '기간 게시'] as const;
export type PostingType = (typeof POSTING_TYPES)[number];

export type PostingItem = {
  key: string; label: string; type: PostingType;
  /** 꼭 해야 하는 것, 그런 일이 있을 때만 하는 것, 법에는 없지만 권하는 것. */
  need: 'must' | 'case' | 'advice';
  who: '직원' | '고객';
  why: string; law?: string; /** 법 조문 */ lawHref?: string;
  /** 어떻게 준비하는지. */
  how: string;
  links?: { href: string; label: string }[];
  /** ERP에서 바로 인쇄한다. */
  print?: 'wage' | 'contacts';
};
const MOEL = (id: string) => `https://www.moel.go.kr/policy/policydata/view.do?bbs_seq=${id}`;
const EQUAL = '남녀고용평등과일ㆍ가정양립지원에관한법률';

export const POSTING_ITEMS: PostingItem[] = [
  { key: 'rules', label: '취업규칙', type: '항상 게시', need: 'must', who: '직원', why: '직원이 자유롭게 볼 수 있는 곳에 늘 붙이거나 갖추어 둡니다. 어기면 과태료 500만원 이하입니다.', law: '근로기준법 제14조, 제116조', lawHref: law('근로기준법', '제14조'),
    how: '노동청에 신고한 최신 취업규칙을 인쇄해 휴게실이나 사무실에 둡니다. 내용을 바꾸면 신고한 뒤 새것으로 바꿉니다.', links: [{ href: MOEL('20260200740'), label: '2026년 표준 취업규칙 받기' }, { href: 'https://labor.moel.go.kr', label: '노동포털에서 신고하기' }] },
  { key: 'labor-law', label: '근로기준법 주요 내용', type: '항상 게시', need: 'must', who: '직원', why: '근로기준법과 시행령의 주요 내용을 취업규칙과 함께 둡니다.', law: '근로기준법 제14조', lawHref: law('근로기준법', '제14조'),
    how: '고용노동부가 게시용으로 만든 최신 요약본은 찾지 못했습니다. 아래에서 법과 시행령을 인쇄해 취업규칙 옆에 두면 됩니다. 노무사가 준 요약 자료가 있으면 그것을 써도 됩니다.', links: [{ href: law('근로기준법'), label: '근로기준법 보기·인쇄' }, { href: law('근로기준법시행령'), label: '시행령 보기·인쇄' }, { href: MOEL('20260200740'), label: '표준 취업규칙(법 내용 설명)' }] },
  { key: 'safety-law', label: '산업안전보건법령 요지', type: '항상 게시', need: 'must', who: '직원', why: '직원이 쉽게 볼 수 있는 곳에 붙이거나 갖추어 둡니다. 어기면 과태료 500만원 이하입니다.', law: '산업안전보건법 제34조, 제175조', lawHref: law('산업안전보건법', '제34조'),
    how: '예시 자료를 받아 인쇄합니다. 2023년 자료라 2026년에 바뀐 내용을 함께 붙이세요. 우리 회사와 맞지 않는 내용은 빼고 만들어도 됩니다.', links: [{ href: 'https://www.moel.go.kr/local/ulsan/info/dataroom/view.do?bbs_seq=20230301085', label: '법령 요지 예시 받기(2023년)' }, { href: MOEL('20260701027'), label: '2026년 바뀐 내용 보기' }, { href: law('산업안전보건법'), label: '산업안전보건법 보기' }] },
  { key: 'msds', label: 'MSDS(물질안전보건자료)', type: '항상 게시', need: 'must', who: '직원', why: '도료, 신너처럼 유해한 제품을 쓰는 자리에서 바로 볼 수 있어야 합니다. 어기면 과태료 500만원 이하입니다.', law: '산업안전보건법 제114조, 제175조', lawHref: law('산업안전보건법', '제114조'),
    how: 'MSDS 메뉴에서 제품마다 게시했는지 적으면 여기에 자동으로 나옵니다.', links: [{ href: '/work/msds', label: 'MSDS 메뉴 열기' }, { href: 'https://msds.kosha.or.kr', label: '화학물질정보 찾기' }] },
  { key: 'harass-policy', label: '성희롱 예방지침', type: '항상 게시', need: 'must', who: '직원', why: '회사가 지침을 만들어 직원이 자유롭게 볼 수 있는 곳에 늘 둡니다.', law: '남녀고용평등법 시행규칙 제5조의2', lawHref: law(`${EQUAL}시행규칙`, '제5조의2'),
    how: '예시 한글 파일을 받아 상담과 조사 절차, 피해자 보호, 징계 내용을 우리 회사에 맞게 고쳐 둡니다.', links: [{ href: MOEL('20260301034'), label: '예방지침 작성 예시 받기' }, { href: 'https://moel.go.kr/local/ulsandongbu/info/policydata/view.do?bbs_seq=20240101797', label: '예방·대응 매뉴얼' }] },
  { key: 'harass-training', label: '성희롱 예방교육 자료', type: '항상 게시', need: 'must', who: '직원', why: '교육한 내용을 교육이 끝난 뒤에도 볼 수 있게 둡니다.', law: '남녀고용평등법 제13조', lawHref: law(EQUAL, '제13조'),
    how: '올해 교육에 쓴 자료를 인쇄해 둡니다. 새로 교육하면 새 자료로 바꿉니다.', links: [{ href: '/training/files', label: '교육자료·증빙 열기' }, { href: MOEL('20260301034'), label: '2026년 교육 영상·강의안 받기' }] },
  { key: 'labor-cost', label: '시간당 공임·표준정비시간', type: '항상 게시', need: 'must', who: '고객', why: '주요 정비 작업의 시간당 공임과 표준정비시간을 정비를 맡기는 고객이 잘 볼 수 있게 붙입니다.', law: '자동차관리법 제58조 제5항', lawHref: law('자동차관리법', '제58조'),
    how: '접수하는 곳이나 고객 대기실에 붙입니다. 공임을 바꾸면 바로 새것으로 바꿉니다.', links: [{ href: law('자동차관리법시행규칙'), label: '게시 방법(시행규칙) 보기' }, { href: 'https://molit.go.kr/USR/I0204/m_45/dtl.jsp?idx=12769', label: '표준정비시간 공개 규정' }] },
  { key: 'cctv', label: 'CCTV 안내판', type: '항상 게시', need: 'case', who: '고객', why: '고객이 드나드는 곳에 CCTV가 있으면 설치 목적과 장소, 촬영 범위와 시간, 관리책임자의 연락처를 적어 붙입니다.', law: '개인정보 보호법 제25조 제4항', lawHref: law('개인정보보호법', '제25조'),
    how: '출입구처럼 잘 보이는 곳에 붙입니다. 건물 안에 여러 대가 있으면 출입구에 하나만 붙여도 됩니다.', links: [{ href: 'https://www.easylaw.go.kr/CSA/template/hwp/csm/1888/2-1-1-5/parsed/content.view.html', label: '안내판 예시 보기' }] },
  { key: 'wage', label: '최저임금 안내', type: '기간 게시', need: 'must', who: '직원', why: '새 최저임금은 시작하기 전날인 12월 31일까지 알려야 합니다. 어기면 과태료 100만원 이하입니다.', law: '최저임금법 제11조, 시행령 제11조', lawHref: law('최저임금법', '제11조'),
    how: '아래에서 안내문을 인쇄해 붙이고, 지난해 것은 뗍니다.', print: 'wage', links: [{ href: 'https://www.minimumwage.go.kr', label: '최저임금위원회 열기' }] },
  { key: 'risk', label: '위험성평가 일정·결과', type: '기간 게시', need: 'must', who: '직원', why: '평가하는 날을 직원에게 미리 알리고, 결과도 함께 봅니다. 새로 온 직원에게는 일을 시작하기 전에 알려 줍니다.', law: '산업안전보건법 제36조, 사업장 위험성평가에 관한 지침(2026-11-04)', lawHref: law('산업안전보건법', '제36조'),
    how: '일정을 먼저 붙이고, 평가가 끝나면 결과로 바꿉니다.', links: [{ href: '/work/risk-assessments', label: '평가표·평가이력 열기' }, { href: 'https://www.law.go.kr/행정규칙/사업장위험성평가에관한지침', label: '위험성평가 지침 보기' }] },
  { key: 'environment', label: '작업환경측정 결과', type: '기간 게시', need: 'case', who: '직원', why: '측정한 결과를 그 작업장의 직원에게 알립니다.', law: '산업안전보건법 제125조', lawHref: law('산업안전보건법', '제125조'),
    how: '측정기관에서 결과서를 받으면 게시판에 붙이거나 교육 때 알립니다.', links: [{ href: '/work/work-environment', label: '작업환경측정 열기' }] },
  { key: 'correction', label: '노동청 시정지시서·명령서', type: '기간 게시', need: 'case', who: '직원', why: '점검에서 시정지시서를 받으면 직원이 잘 볼 수 있는 곳에 붙입니다.', law: '근로감독관집무규정(산업안전보건) 별지 서식',
    how: '받은 날 붙이고, 고친 결과를 노동청에 낼 때까지 떼지 않습니다.' },
  { key: 'contacts', label: '비상연락망', type: '항상 게시', need: 'advice', who: '직원', why: '게시하라고 정한 법은 찾지 못했지만, 사고가 났을 때 바로 연락하려면 두는 것이 좋습니다.',
    how: '개인 휴대폰번호는 본인 동의를 받고 넣습니다. 고객이 보는 곳에는 붙이지 마세요.', print: 'contacts' },
];
export const postingItem = (key: unknown): PostingItem | undefined => POSTING_ITEMS.find((i) => i.key === key);

/** 고시된 최저임금(시간급). 해마다 8월 초에 고용노동부가 다음 해 금액을 고시한다. */
export const MIN_WAGES: Record<number, number> = { 2026: 10_320, 2027: 10_700 };
export const MONTH_HOURS = 209;
