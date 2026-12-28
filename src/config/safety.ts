// 안전보건관리 체계. 근거: 2026-12-28 사용자가 보낸 'DM 안전보건관리 체계도'(3개 대분류, 12개 업무).
import type { RegisterKey } from '@/config/registers';

export type SafetyLink = { label: string; href: string };
export type SafetyKey = 'policy' | 'org' | 'training' | 'join' | 'risk' | 'patrol' | 'equipment' | 'health' | 'accident' | 'emergency' | 'contractor' | 'review';
const reg = (label: string, key: RegisterKey): SafetyLink => ({ label, href: `/work/${key}` });
export const SAFETY_MAP: { title: string; items: { key: SafetyKey; label: string; links: SafetyLink[] }[] }[] = [
  { title: '운영 기반', items: [
    { key: 'policy', label: '목표 및 경영방침', links: [{ label: '경영방침', href: '/safety/policy' }, { label: '목표', href: '/safety/goals' }, { label: '연간계획', href: '/safety/plan' }, reg('예산', 'safety-budget')] },
    { key: 'org', label: '조직 및 담당자', links: [{ label: '조직도', href: '/safety/org' }, { label: '업무분장', href: '/safety/org#duties' }] },
    { key: 'training', label: '안전보건교육', links: [{ label: '직원교육', href: '/training' }, reg('담당자 교육', 'risk-training'), { label: '교육일정표', href: '/training/plan' }] },
    { key: 'join', label: '참여 및 소통', links: [reg('의견·회의', 'opinions'), { label: '게시 서류', href: '/postings' }] },
  ] },
  { title: '현장 실행', items: [
    { key: 'risk', label: '위험성평가', links: [{ label: '전체 단계', href: '/safety/risk' }, reg('위험요인', 'risk-assessments'), reg('개선대책', 'risk-actions')] },
    { key: 'patrol', label: '안전점검·TBM', links: [reg('TBM', 'tbm'), reg('순회점검', 'patrol'), reg('설비별 점검', 'equipment-checks'), reg('보호구', 'protective')] },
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

/** 저장한 방침이 없을 때 보여주는 초안. 우리 회사 작업에 맞춰 쓴 예시이고, 사용자가 정해야 방침이 된다. */
export const POLICY_DRAFT = {
  lead: '우리는 직원의 생명과 건강을 어떤 일정과 매출보다 앞에 두며, 다음 다섯 가지를 지킨다.',
  items: [
    { title: '법을 지키는 일터', body: '안전보건 법령과 회사 규정을 작업의 첫 번째 기준으로 삼는다.' },
    { title: '위험을 먼저 찾는 일터', body: '판금, 도장, 정비 작업의 위험을 직원과 함께 찾고, 찾은 위험은 기한을 정해 고친다.' },
    { title: '배우고 나누는 일터', body: '모든 직원이 필요한 교육을 받고, 작업 전에 그날의 위험을 서로 나눈다.' },
    { title: '건강을 지키는 일터', body: '유기용제, 분진, 소음으로부터 직원의 건강을 지키고 검진과 측정을 빠뜨리지 않는다.' },
    { title: '멈출 수 있는 일터', body: '위험하다고 느끼면 누구나 작업을 멈출 수 있고, 그 일로 불이익을 받지 않는다.' },
  ],
};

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
