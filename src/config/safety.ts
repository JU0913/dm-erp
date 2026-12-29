// 안전보건관리 체계. 근거: 2026-12-28 사용자가 보낸 'DM 안전보건관리 체계도'(3개 대분류, 12개 업무).
import type { RegisterKey } from '@/config/registers';

export type SafetyLink = { label: string; href: string };
export type SafetyKey = 'policy' | 'org' | 'training' | 'join' | 'risk' | 'patrol' | 'equipment' | 'health' | 'accident' | 'emergency' | 'contractor' | 'review';
const reg = (label: string, key: RegisterKey): SafetyLink => ({ label, href: `/work/${key}` });
export const SAFETY_MAP: { title: string; items: { key: SafetyKey; label: string; links: SafetyLink[] }[] }[] = [
  { title: '운영 기반', items: [
    { key: 'policy', label: '목표 및 경영방침', links: [{ label: '경영방침', href: '/safety/policy' }, { label: '목표', href: '/safety/goals' }, { label: '추진계획', href: '/safety/goals/plan' }, { label: '연간계획', href: '/safety/plan' }, reg('예산', 'safety-budget')] },
    { key: 'org', label: '조직 및 담당자', links: [{ label: '조직도', href: '/safety/org' }, { label: '업무분장', href: '/safety/org#duties' }] },
    { key: 'training', label: '안전보건교육', links: [{ label: '직원교육', href: '/training' }, reg('평가담당자 교육', 'risk-training'), { label: '교육일정표', href: '/training/plan' }] },
    { key: 'join', label: '참여 및 소통', links: [reg('의견·회의', 'opinions'), { label: '게시 서류', href: '/postings' }] },
  ] },
  { title: '현장 실행', items: [
    { key: 'risk', label: '위험성평가', links: [{ label: '전체 단계', href: '/safety/risk' }, reg('위험요인', 'risk-assessments'), reg('개선대책', 'risk-actions')] },
    { key: 'patrol', label: '안전점검·TBM', links: [reg('TBM', 'tbm'), reg('TBM 주제', 'tbm-topics'), reg('순회점검', 'patrol'), reg('설비별 점검', 'equipment-checks'), reg('보호구', 'protective')] },
    { key: 'equipment', label: '설비 및 작업안전', links: [reg('설비대장', 'equipment'), reg('법정검사', 'inspections'), reg('작업 안전수칙', 'work-safety')] },
    { key: 'health', label: '건강·보건관리', links: [reg('건강진단', 'health-checks'), reg('작업환경측정', 'work-environment'), reg('근골격 조사', 'musculoskeletal'), reg('MSDS', 'msds')] },
  ] },
  { title: '점검 및 개선', items: [
    { key: 'accident', label: '아차사고·산업재해', links: [{ label: '산업재해', href: '/safety/accidents' }, reg('아차사고', 'near-miss')] },
    { key: 'emergency', label: '비상대응', links: [reg('상황별 대응·훈련', 'emergency'), { label: '비상연락망', href: '/postings/contacts' }] },
    { key: 'contractor', label: '외주·출입관리', links: [reg('외주업체', 'contractors')] },
    { key: 'review', label: '이행점검·개선', links: [reg('이행점검', 'safety-review'), { label: '늦은 일', href: '/tasks?f=overdue&dept=repair' }] },
  ] },
];

export type MetricKey = 'accident' | 'actions' | 'training' | 'tbm' | 'health' | 'patrol' | 'checks' | 'opinions' | 'near' | 'budget';
/** most: 이만큼을 넘지 않는다. least: 이만큼 이상 한다. */
export type GoalMetric = { key: MetricKey; label: string; unit: '%' | '건' | '번'; way: 'most' | 'least'; source: string; href: string; target: number; owner: string };
/** 법에서 정한 숫자가 아니라 처음 채워 두는 값이다. 화면에서 바꾼다. */
export const GOAL_METRICS: GoalMetric[] = [
  { key: 'accident', label: '산업재해', unit: '건', way: 'most', source: '산업재해', href: '/safety/accidents', target: 0, owner: '대표이사' },
  { key: 'actions', label: '위험 개선조치 끝내기', unit: '%', way: 'least', source: '개선대책', href: '/work/risk-actions', target: 100, owner: '관리감독자' },
  { key: 'training', label: '안전보건교육 이수', unit: '%', way: 'least', source: '교육 기록', href: '/training', target: 100, owner: '실무담당자' },
  { key: 'tbm', label: '작업 전 TBM', unit: '%', way: 'least', source: 'TBM', href: '/work/tbm', target: 100, owner: '관리감독자' },
  { key: 'health', label: '건강진단 받기', unit: '%', way: 'least', source: '건강진단', href: '/work/health-checks', target: 100, owner: '실무담당자' },
  { key: 'patrol', label: '현장 순회점검', unit: '%', way: 'least', source: '순회점검', href: '/work/patrol', target: 100, owner: '관리감독자' },
  { key: 'checks', label: '검사 기한 지키기', unit: '%', way: 'least', source: '검사·점검 현황', href: '/checks', target: 100, owner: '관리감독자' },
  { key: 'opinions', label: '직원 의견 듣기', unit: '번', way: 'least', source: '의견청취', href: '/work/opinions', target: 4, owner: '대표이사' },
  { key: 'near', label: '아차사고 찾기', unit: '건', way: 'least', source: '아차사고', href: '/work/near-miss', target: 12, owner: '관리감독자' },
  { key: 'budget', label: '안전보건 예산 쓰기', unit: '%', way: 'least', source: '예산', href: '/work/safety-budget', target: 100, owner: '대표이사' },
];
export const metricOf = (key: string) => GOAL_METRICS.find((m) => m.key === key);

/** 대표이사가 서명한 우리 회사 방침([별지 2], 2026-12-28 사용자가 보냄). 대표자 이름은 법인정보에서 가져온다. */
export const POLICY_SIGNED_ON = '2026-12-14';
export const POLICY_SIGNED = {
  lead: '㈜디엠공업사는 경영활동 전반에 전 사원의 안전과 보건을 기업의 최우선 가치로 인식하고, 법규 및 기준을 준수하는 안전보건관리체계를 구축하여 전 직원이 안전하고 쾌적한 환경에서 근무할 수 있도록 최선을 다한다.\n\n이를 위해 다음과 같은 안전보건 활동을 통해 지속적으로 안전보건환경을 개선한다.',
  items: [
    '경영책임자는 ‘근로자의 생명 보호’와 ‘안전한 작업환경 조성’을 기업경영 활동의 최우선 목표로 삼는다.',
    '경영책임자는 사업장에 안전보건관리체계를 구축하여 사업장의 위험요인 제거·통제를 위한 충분한 인적·물적 자원을 제공한다.',
    '안전보건 목표를 설정하고, 이를 달성하기 위한 세부적인 실행계획을 수립하여 이행한다.',
    '안전보건 관계 법령 및 관련 규정을 준수하는 내부규정을 수립하여 충실히 이행한다.',
    '근로자의 참여를 통해 위험요인을 파악하고, 파악된 위험요인은 반드시 개선하고, 교육을 통해 공유한다.',
    '모든 구성원이 자신의 직무와 관련된 위험요인을 알도록 하고, 위험요인 제거·대체 및 통제기법에 관해 교육·훈련을 실시한다.',
    '모든 공급자와 계약자가 우리의 안전보건 방침과 안전 요구사항을 준수하도록 한다.',
    '모든 구성원은 안전보건활동에 대한 책임과 의무를 성실히 준수토록 한다.',
  ].map((body) => ({ title: '', body })),
};

/** 안전보건활동 목표/세부추진계획([별지 3], 2026-12-28 사용자가 보냄). plan은 1~4분기 계획 표시. 회사 사정을 적은 '실적·부진사유'는 넣지 않고 파일에서 읽는다. */
export type PlanItem = { key: string; title: string; plan: string; metric: string; owner: string };
const item = (key: string, title: string, plan: string, metric: string, owner: '전부서' | '안전'): PlanItem => ({ key, title, plan, metric, owner });
export const PLAN_AIM = '산재사고 Zero 또는 근로손실일수 Zero';
export const GOAL_PLAN: PlanItem[] = [
  item('risk-regular', '최초·정기 위험성평가', '0010', '1회/년 이상', '전부서'),
  item('risk-occasional', '수시 위험성평가', '0000', '발생 시(산업재해 등)', '전부서'),
  item('risk-high', '고위험 개선', '1111', '개선이행', '전부서'),
  item('opinions', '근로자 의견 청취(아차사고수집)', '0001', '1회/년간', '안전'),
  item('edu-hire', '채용시안전보건교육', '1111', '8시간/년간', '전부서'),
  item('edu-regular', '정기안전보건교육', '1111', '6시간/분기', '전부서'),
  item('edu-supervisor', '관리감독자 정기교육', '0001', '16시간/년간', '안전'),
  item('edu-special', '특별안전보건교육', '1111', '16시간/발생시', '안전'),
  item('committee', '산업안전보건위원회', '0000', '1회/분기', '안전'),
  item('standards', '작업표준 제·개정', '0000', '변경시', '안전'),
  item('inspection', '안전검사', '0001', '2년 주기', '안전'),
  item('fire', '소방시설 정기점검', '0000', '1회/월', '안전'),
  item('joint-check', '합동안전점검', '0000', '1회/월', '안전'),
  item('health-general', '일반 건강검진', '0100', '1회/년', '안전'),
  item('health-special', '특수 건강검진', '0100', '1회/년', '안전'),
  item('health-placement', '배치전 건강검진', '1111', '해당시', '안전'),
  item('health-follow', '유소견자 사후관리', '1111', '해당시', '안전'),
  item('drill', '비상조치훈련', '0001', '1회/분기', '전부서'),
  item('permit', '작업허가서 발부', '1111', '단위 작업별', '전부서'),
  item('tbm', 'TBM 실시', '1111', '단위 작업별', '전부서'),
  item('budget', '안전보건 예산 집행', '0101', '수립 예산 이행', '전부서'),
  item('corrective', '시정조치 이행', '1111', '수시', '전부서'),
  item('review', '경영자 검토', '0001', '1회/년', '안전'),
];

export const DUTY_LEVELS = ['책임', '실행', '확인', '참여', '-'] as const;
export type DutyLevel = (typeof DUTY_LEVELS)[number];
export type Duty = { task: string; ceo: DutyLevel; officer: DutyLevel; supervisor: DutyLevel; staff: DutyLevel; when: string };
/** 처음 채워 두는 업무분장. 화면에서 바꾼다. */
export const DUTY_DRAFT: Duty[] = [
  { task: '경영방침·목표·예산', ceo: '책임', officer: '실행', supervisor: '참여', staff: '참여', when: '해마다' },
  { task: '위험성평가·개선조치', ceo: '책임', officer: '실행', supervisor: '실행', staff: '참여', when: '해마다, 작업이 바뀔 때' },
  { task: 'TBM·현장 점검', ceo: '확인', officer: '확인', supervisor: '책임', staff: '참여', when: '작업하는 날' },
  { task: '안전보건교육', ceo: '확인', officer: '책임', supervisor: '실행', staff: '참여', when: '연간 교육일정표' },
  { task: '설비 점검·검사', ceo: '확인', officer: '실행', supervisor: '책임', staff: '참여', when: '설비별 기한' },
  { task: '건강진단·작업환경측정', ceo: '확인', officer: '책임', supervisor: '참여', staff: '참여', when: '대상별 기한' },
  { task: '사고·비상대응', ceo: '책임', officer: '실행', supervisor: '실행', staff: '참여', when: '생기면 바로' },
];
