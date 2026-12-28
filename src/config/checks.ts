// 점검·검사 항목. 원본 기록은 담당 메뉴(관리대장)에 있고, 통합 현황판(/checks)은 그것을 모아 보여준다.
// 항목마다 적는 칸이 다르다. 주기는 확인된 것만 넣고, 나머지는 검사 성적서를 보고 사용자가 적는다.
import type { FieldDef } from '@/lib/company';
import type { RegisterKey } from '@/config/registers';
import type { Rule } from '@/config/rules';

export const CHECK_GROUPS = [{ key: 'facility', label: '시설·장비관리' }, { key: 'environment', label: '환경관리' }, { key: 'safety', label: '안전보건관리' }] as const;
export type CheckGroup = (typeof CHECK_GROUPS)[number]['key'];
export type Check = {
  label: string; group: CheckGroup; menu: RegisterKey;
  /** 제목 칸 이름과 처음에 채워 둘 제목. */
  title: string; preset: string;
  equipment?: 'optional' | 'required';
  fields: FieldDef[];
  /** 처음 등록할 때 채워 둘 값. 두 번째부터는 지난 기록을 이어받는다. */
  defaults?: Record<string, string | number>;
  rules?: Rule[];
};
const text = (key: string, label: string, hint?: string, max = 200): FieldDef => ({ key, label, hint, max });
const long = (key: string, label: string, hint?: string): FieldDef => ({ key, label, type: 'textarea', max: 2000, hint });
const date = (key: string, label: string): FieldDef => ({ key, label, type: 'date' });
const num = (key: string, label: string, hint?: string): FieldDef => ({ key, label, type: 'number', hint });
const pick = (key: string, label: string, ...options: string[]): FieldDef => ({ key, label, type: 'select', options });
const CYCLE = num('cycle', '주기(개월)', '다음 기한을 자동으로 넣습니다');
const PASS = pick('result', '결과', '합격', '불합격', '확인 중');
const FINE = pick('result', '결과', '이상 없음', '조치 필요');
const LIMIT = pick('result', '결과', '기준 안', '기준 넘음', '확인 중');
const FOUND = long('hazard', '지적·발견한 내용');

export const CHECKS = {
  // 1. 시설·장비관리
  precision: { label: '정비장비 정도검사', group: 'facility', menu: 'inspections', title: '검사할 장비', preset: '정비장비 정도검사', equipment: 'optional',
    fields: [text('agency', '검사 기관'), date('on', '검사받은 날'), PASS, text('number', '성적서 번호'), CYCLE] },
  pressure: { label: '콤프레샤 압력용기 안전검사', group: 'facility', menu: 'inspections', title: '검사할 압력용기', preset: '콤프레샤 압력용기 안전검사', equipment: 'optional',
    fields: [pick('target', '검사 대상인지', '확인 전', '대상', '대상 아님'), text('pressure', '설계압력(MPa)', '명판에 적힌 값. 예: 0.98', 30), text('diameter', '안지름(mm)', '예: 500', 30), text('volume', '용량(L)', undefined, 30), text('agency', '검사 기관'), date('on', '검사받은 날'), PASS, text('number', '합격증 번호'), CYCLE],
    rules: [
      { text: '설계압력이 0.2MPa를 넘는 공기탱크는 안전검사 대상입니다. 안지름이 150mm 이하이거나, 탱크 위에 왕복동 압축기를 붙인 소형 콤프레샤는 빠집니다. 명판을 보고 확인하세요.', law: '안전검사 절차에 관한 고시 별표 1(산업안전보건공단 안내)' },
      { text: '설치가 끝난 날부터 3년 안에 처음 받고, 그 뒤 2년마다 받습니다.', law: '산업안전보건법 시행규칙 제126조' }] },
  lift: { label: '리프트 정기점검', group: 'facility', menu: 'inspections', title: '점검할 리프트', preset: '리프트 정기점검', equipment: 'optional',
    fields: [text('person', '점검한 사람·업체'), date('on', '점검한 날'), FINE, long('items', '점검한 항목'), FOUND, CYCLE],
    defaults: { items: '와이어로프·체인 상태\n잠금장치·안전고리\n유압 누유\n받침대·고무 패드\n바닥 고정볼트\n조작 스위치·비상정지' } },
  electric: { label: '전기안전점검', group: 'facility', menu: 'fire-electric', title: '점검 내용', preset: '전기안전점검', equipment: 'optional',
    fields: [text('partner', '점검 업체'), date('on', '점검한 날'), FINE, FOUND, CYCLE] },
  fire: { label: '소방시설 점검', group: 'facility', menu: 'fire-electric', title: '점검 내용', preset: '소방시설 점검', equipment: 'optional',
    fields: [pick('kind', '점검 구분', '작동점검', '종합점검', '회사 자체점검'), text('partner', '점검 업체'), date('on', '점검한 날'), FINE, FOUND, date('reported_on', '소방서에 보고한 날'), CYCLE] },
  // 2. 환경관리
  air: { label: '대기배출시설 자가측정', group: 'environment', menu: 'air-measure', title: '측정할 배출구', preset: '대기배출시설 자가측정', equipment: 'optional',
    fields: [text('agency', '측정 대행업체'), date('on', '측정한 날'), LIMIT, long('items', '측정 항목과 값', '예: 먼지 3.2mg/㎥ (기준 50)'), text('number', '성적서 번호'), CYCLE] },
  greenlink: { label: 'IoT 그린링크 정상전송 확인', group: 'environment', menu: 'greenlink', title: '확인할 내용', preset: 'IoT 그린링크 정상전송 확인', equipment: 'optional',
    fields: [date('on', '확인한 날'), pick('result', '전송 상태', '정상', '조치 필요'), text('person', '확인한 사람'), long('hazard', '이상 내용과 조치'), text('partner', '관리 업체'), CYCLE] },
  filter: { label: '방지시설 필터·활성탄 교체 및 점검', group: 'environment', menu: 'filters', title: '교체·점검 내용', preset: '방지시설 필터·활성탄 교체 및 점검', equipment: 'optional',
    fields: [pick('type', '한 일', '필터 교체', '활성탄 교체', '필터·활성탄 모두 교체', '점검만'), date('on', '교체·점검한 날'), text('amount_text', '수량', '예: 필터 4장, 활성탄 200kg'), text('partner', '교체 업체'), FINE, FOUND, text('waste', '폐필터·폐활성탄 처리', '예: 처리업체에 넘김'), CYCLE] },
  // 3. 안전보건관리
  workenv: { label: '작업환경측정', group: 'safety', menu: 'work-environment', title: '측정 이름', preset: '작업환경측정',
    fields: [long('process', '측정할 작업과 유해인자'), text('agency', '측정 기관'), date('on', '측정한 날'), LIMIT, date('reported_on', '노동청에 보고한 날'), CYCLE],
    // 2026년 상반기 작업환경측정 결과표에서 옮겼다.
    defaults: { agency: '라움보건환경 주식회사', cycle: 6, process: '판금: 용접흄 및 분진, 산화철 분진과 흄, 망간 및 무기화합물\n도장·샌딩: 활석(호흡성), 알루미늄, 이산화티타늄, 산화철, 은, 혼합유기화합물(스티렌, 초산부틸, 메틸이소부틸케톤, 크실렌, 에틸벤젠, 아세톤, 톨루엔), 이소프로필알코올, 메틸에틸케톤, 2-부톡시에탄올, sec-부틸알코올' },
    rules: [
      { text: '작업장이나 공정을 새로 가동하거나 바꾸면 그날부터 30일 안에 측정하고, 그 뒤 반기에 1번 이상 측정합니다.', law: '산업안전보건법 시행규칙 제190조' },
      { text: '최근 1년 동안 공정이 바뀌지 않았고 최근 2번 모두 노출기준 미만이면 1년에 1번 이상으로 할 수 있습니다.', law: '산업안전보건법 시행규칙 제190조' }] },
  msk: { label: '근골격계 유해요인조사', group: 'safety', menu: 'musculoskeletal', title: '조사 이름', preset: '근골격계 유해요인조사',
    fields: [text('person', '조사자'), date('on', '조사한 날'), CYCLE], defaults: { cycle: 36 },
    rules: [
      { text: '부담작업이 있으면 3년마다 조사합니다. 새 사업장은 문을 연 날부터 1년 안에 처음 조사합니다.', law: '산업안전보건기준에 관한 규칙 제657조 제1항' },
      { text: '근골격계질환자가 생기거나, 부담작업에 해당하는 새 작업·설비를 들이거나, 업무량·작업공정 등 작업환경을 바꾸면 1개월 안에 조사합니다.', law: '산업안전보건기준에 관한 규칙 제657조 제2항' },
      { text: '근로자대표나 그 작업을 하는 직원이 조사에 참여하고, 면담·증상 설문·인간공학적 조사를 모두 합니다. 결과는 해당 직원에게 알립니다.', law: '산업안전보건기준에 관한 규칙 제657조 제3항, 제658조, 제661조' }] },
  general: { label: '일반건강진단', group: 'safety', menu: 'health-checks', title: '검진 이름', preset: '일반건강진단',
    fields: [text('people', '받을 사람', '예: 전 직원, 사무직'), text('agency', '검진 기관'), date('on', '검진한 날'), pick('result', '진행', '모두 받음', '일부 남음'), text('left', '아직 안 받은 사람'), CYCLE],
    rules: [
      { text: '현장직은 1년에 1번, 사무직은 2년에 1번 이상 받습니다. 사무직은 작업장과 같은 구역이 아닌 사무실에서 서무·인사·경리 같은 일을 하는 사람만입니다.', law: '산업안전보건법 시행규칙 제197조' },
      { text: '국민건강보험공단 건강검진을 받으면 일반건강진단을 받은 것으로 봅니다. 공단에서 회사로 보낸 대상자 명단과 이 명단을 견주어 보세요.', law: '산업안전보건법 시행규칙 제196조' },
      { text: '올해 검진은 12월 31일까지입니다. 회사가 하지 않으면 1명당 과태료가 1차 10만원, 2차 20만원, 3차 30만원입니다.', law: '산업안전보건법 시행령 별표 35' },
      { text: '안 받은 사람에게는 두 번 이상 알리고, 알린 날짜와 방법을 특이사항에 남겨 두세요.' }] },
  special: { label: '특수건강진단', group: 'safety', menu: 'health-checks', title: '검진 이름', preset: '특수건강진단',
    fields: [long('process', '대상 작업과 유해인자'), text('people', '받을 사람'), text('agency', '검진 기관'), date('on', '검진한 날'), pick('result', '진행', '모두 받음', '일부 남음'), text('left', '아직 안 받은 사람'), CYCLE],
    defaults: { cycle: 12, process: '판금: 용접흄 및 분진, 산화철, 망간, 자외선 (12개월)\n도장·샌딩: 산화철, 알루미늄, 스티렌, 메틸이소부틸케톤, 크실렌, 에틸벤젠, 아세톤, 톨루엔, 이소프로필알코올, 메틸에틸케톤, 2-부톡시에탄올, sec-부틸알코올 (12개월), 활석 (24개월)\n일반정비: 에틸렌글리콜 (12개월)' },
    rules: [{ text: '2026년 상반기 작업환경측정 결과표의 「특수 건강진단 대상 안내」를 옮겼습니다. 대상과 주기는 검진 기관에서 마지막으로 확인하세요.', law: '산업안전보건법 제130조' }] },
  placement: { label: '배치전건강진단', group: 'safety', menu: 'health-checks', title: '검진 이름', preset: '배치전건강진단',
    fields: [text('people', '받을 사람'), date('start_on', '일을 시작하는 날'), text('process', '맡을 작업', '예: 도장'), text('agency', '검진 기관'), date('on', '검진한 날'), pick('result', '진행', '모두 받음', '일부 남음')],
    rules: [{ text: '판금, 도장처럼 특수건강진단 대상 작업에 새로 배치하기 전에 받습니다.', law: '산업안전보건법 제130조 제2항' }] },
} satisfies Record<string, Check>;
export type CheckKey = keyof typeof CHECKS;
export const CHECK_KEYS = Object.keys(CHECKS) as CheckKey[];
export const isCheck = (v: unknown): v is CheckKey => typeof v === 'string' && Object.hasOwn(CHECKS, v);
export const checkDef = (key: CheckKey): Check => CHECKS[key];
export const checksOf = (menu: string) => CHECK_KEYS.filter((k) => CHECKS[k].menu === menu);
