// 메뉴마다 쓰는 관리대장의 칸. 화면과 저장 구조는 모두 같고 여기서 칸만 다르다.
// 법정 주기나 기한은 여기에 적지 않는다. 확인되지 않은 규칙을 지어내지 않고, 기한은 사용자가 적는다.
import { POSTING_ITEMS, POSTING_TYPES } from '@/config/postings';
import { PAGE_RULES, type Rule } from '@/config/rules';
import type { FieldDef } from '@/lib/company';

export type Register = {
  label: string;
  /** task: 처리하고 끝내는 일. ledger: 계속 관리하는 대장. */
  kind: 'task' | 'ledger';
  /** 제목 칸 이름. */
  title: string;
  /** 기한 칸 이름. 없으면 기한을 묻지 않는다. */
  due?: string;
  /** 기한 며칠 전부터 할 일에 띄울지. */
  lead?: number;
  fields: FieldDef[];
  /** 목록에 함께 보여줄 칸. */
  column?: string;
  /** 설비대장에서 설비를 고른다. */
  equipment?: 'optional' | 'required';
  /** 위험요인이 있어 개선조치를 이어서 만들 수 있다. */
  hazard?: string;
  /** 관청에 내거나 법에서 정한 기한이 있는 일. 홈의 '법정업무 기한'에 나온다. */
  legal?: boolean;
  /** 지정받은 사람만 보는 민감 영역. DB의 work_area()와 같아야 한다. */
  area?: 'payroll' | 'health_check' | 'litigation';
  hint?: { text: string; links?: { href: string; label: string }[] };
  /** 담당 칸을 맨 위로 올려 그 기록의 주인공(직원)을 고르게 한다. */
  person?: string;
  rules?: Rule[];
};

const text = (key: string, label: string, hint?: string, max = 200): FieldDef => ({ key, label, hint, max });
const long = (key: string, label: string): FieldDef => ({ key, label, type: 'textarea', max: 2000 });
const date = (key: string, label: string): FieldDef => ({ key, label, type: 'date' });
const won = (key: string, label: string): FieldDef => ({ key, label: `${label}(원)`, type: 'number' });
const pick = (key: string, label: string, ...options: string[]): FieldDef => ({ key, label, type: 'select', options });
const must = (field: FieldDef): FieldDef => ({ ...field, required: true });
const task = (label: string, title: string, due: string, fields: FieldDef[], more: Partial<Register> = {}): Register => ({ label, kind: 'task', title, due, fields, lead: 14, ...more });
const ledger = (label: string, title: string, fields: FieldDef[], more: Partial<Register> = {}): Register => ({ label, kind: 'ledger', title, fields, lead: 30, ...more });
const RESULT = pick('result', '점검 결과', '이상 없음', '조치 필요');

export const REGISTERS = {
  // 01 법인·법무
  shareholders: ledger('주주', '주주 이름', [{ key: 'shares', label: '주식 수', type: 'number' }, date('acquired_on', '취득한 날')], { column: 'shares', hint: { text: '주주명부 서식은 문서보관함에서 만들어 인쇄합니다.', links: [{ href: '/documents/new', label: '문서 작성' }] } }),
  officers: ledger('임원', '임원 이름', [pick('position', '직책', '대표이사', '사내이사', '사외이사', '감사', '기타'), date('appointed_on', '취임한 날'), date('registered_on', '등기한 날')], { due: '임기 끝나는 날', column: 'position' }),
  'registry-changes': task('등기 변경', '바뀐 내용', '등기 기한', [date('occurred_on', '바뀐 날'), date('registered_on', '등기한 날'), text('agent', '맡긴 곳', '예: 법무사 사무소')], { legal: true }),
  meetings: task('주주총회·이사회', '안건', '회의하는 날', [pick('type', '회의 구분', '정기주주총회', '임시주주총회', '이사회'), text('attendees', '참석자'), long('decision', '결정한 내용')], { column: 'type' }),
  contracts: ledger('계약', '계약 이름', [pick('type', '구분', '임대차', '공급·구매', '용역', '금융·리스', '기타'), text('partner', '상대방'), date('start_on', '시작일'), won('amount', '금액')], { due: '계약 끝나는 날', column: 'partner' }),
  disputes: task('법률분쟁', '사건·분쟁 이름', '다음 기일·기한', [text('partner', '상대방'), pick('stage', '단계', '내용증명', '협의', '조정', '소송', '종결'), text('agency', '법원·기관'), long('progress', '진행 내용')], { area: 'litigation', column: 'stage' }),
  permits: ledger('인허가·증명서', '인허가·증명서 이름', [pick('type', '종류', '정비업 등록', '대기배출시설', '수질오염원', '폐기물', '건물·토지', '소방·위험물', '영업·세무', '기타'), text('agency', '관할 기관', '예: 서초구청'), text('number', '번호'), date('issued_on', '발급받은 날'), text('from', '이전 사업자', '양도받은 것만'), date('taken_on', '양도받은 날')], { due: '갱신·만료일(없으면 비움)', column: 'agency', hint: { text: '갱신 기간이 없는 증명서는 갱신·만료일을 비워 두세요. 등록한 뒤 파일을 올리면 바로 보고 인쇄할 수 있습니다. 사업자등록증, 등기부등본, 정비업 등록증은 법인서류에 있습니다.', links: [{ href: '/corp/papers', label: '법인서류 보기' }] } }),
  // 02 인사·노무
  insurance: task('4대보험', '신고 내용', '신고 기한', [pick('type', '구분', '취득', '상실', '보수 변경', '기타'), text('person', '대상 직원'), text('agency', '신고한 곳')], { legal: true, column: 'type' }),
  // 03 재무·회계
  cards: ledger('카드', '카드 이름', [text('company', '카드사'), text('last4', '카드번호 끝 4자리', '전체 번호는 적지 마세요', 4), text('user', '쓰는 사람'), text('pay_day', '결제일', '예: 매월 25일')], { due: '유효기간 끝', column: 'company' }),
  loans: ledger('대출', '대출 이름', [text('bank', '금융기관'), won('amount', '대출금'), won('balance', '남은 금액'), won('monthly', '매달 갚는 금액')], { due: '만기일', column: 'bank' }),
  sales: task('매입·매출·미수금', '내용', '입금·지급 예정일', [must(pick('type', '구분', '매출', '매입')), text('partner', '거래처'), must(won('amount', '금액')), must(date('on', '발생한 날')), pick('invoice', '세금계산서', '발행·받음', '아직', '해당 없음')], { column: 'partner', hint: { text: '입금이나 지급을 확인하면 완료 처리하세요. 완료하지 않은 매출이 미수금입니다.' } }),
  expenses: task('지출', '지출 내용', '지급 예정일', [must(won('amount', '금액')), pick('type', '구분', '부품·자재', '외주', '시설·장비', '차량', '사무·소모품', '기타'), text('partner', '지급한 곳'), date('on', '지출한 날')], { column: 'type' }),
  'fixed-costs': ledger('고정비', '고정비 이름', [must(won('amount', '한 달 금액')), text('pay_day', '나가는 날', '예: 매월 10일'), text('method', '내는 방법', '예: 자동이체')], { due: '계약 끝나는 날', column: 'pay_day' }),
  taxes: task('세금·세무신고', '신고·납부 내용', '신고·납부 기한', [pick('type', '세금 종류', '부가가치세', '원천세', '지방소득세', '법인세', '기타'), text('period', '귀속 기간', '예: 2027년 1월분'), won('amount', '금액')], { legal: true, column: 'type' }),
  'director-money': task('가지급금·임원보수', '내용', '정산 예정일', [pick('type', '구분', '가지급금', '가수금', '임원보수'), text('person', '대상자'), won('amount', '금액'), date('on', '발생한 날')], { area: 'payroll', column: 'type' }),
  closing: task('자금현황·결산', '내용', '마감일', [pick('type', '구분', '월 결산', '분기 결산', '연 결산', '자금 계획'), text('period', '기준 기간', '예: 2027년 1월'), long('summary', '요약')], { column: 'type' }),
  // 04 안전보건
  'safety-policy': ledger('경영방침·목표·조직도·업무분장', '문서 이름', [pick('type', '구분', '경영방침', '목표', '조직도', '업무분장'), text('year', '적용 연도', '예: 2027년', 20), date('on', '정한 날')], { due: '다음 검토일', column: 'type' }),
  'risk-rules': ledger('위험성평가 실시규정', '규정 이름', [date('on', '시행한 날'), long('content', '주요 내용')], { due: '다음 검토일' }),
  'risk-training': task('평가담당자 교육', '교육 이름', '교육 기한', [text('person', '담당자'), text('agency', '교육 기관'), date('on', '수료한 날')], { column: 'person', hint: { text: '위험성평가를 맡은 사람(실무담당자, 관리감독자)이 평가하는 방법을 배우는 교육입니다. 누가 언제 받았는지 적고 수료증을 올리세요. 안전보건공단의 평가담당자 교육을 마친 시간은 관리감독자 교육 시간으로도 인정됩니다. 전 직원이 받는 안전보건교육은 교육 기록에 적습니다.', links: [{ href: '/training/sessions', label: '교육 기록' }, { href: 'https://www.law.go.kr/행정규칙/사업장위험성평가에관한지침', label: '지침 제18조·제30조' }] } }),
  'risk-meetings': task('평가회의', '회의 안건', '회의하는 날', [text('attendees', '참석자'), long('content', '논의한 내용')], {}),
  'risk-assessments': task('평가표·평가이력', '작업·공정', '조치·재평가 기한', [must(long('hazard', '위험요인')), long('current', '지금 하고 있는 안전조치'), pick('level', '위험성', '높음', '보통', '낮음'), pick('allow', '그대로 두어도 되나', '그대로 둠', '줄여야 함'), text('participants', '함께 평가한 직원'), date('on', '평가한 날')], { equipment: 'optional', hazard: 'hazard', column: 'level' }),
  'risk-actions': task('개선조치 관리', '개선할 내용', '조치 기한', [long('hazard', '위험요인'), long('action', '조치한 내용'), pick('before', '조치 전 위험성', '높음', '보통', '낮음'), pick('after', '조치 후 위험성', '높음', '보통', '낮음'), text('participants', '함께 확인한 직원'), won('cost', '비용')], { equipment: 'optional', hint: { text: '평가표, 순회점검, 아차사고에서 개선조치 만들기를 누르면 위험요인이 그대로 넘어옵니다.' } }),
  'risk-share': task('결과 공유·기록 보존', '공유한 내용', '공유할 날', [pick('method', '알린 방법', '게시', 'TBM', '교육', '회의', '문서 전달', '문자·메신저'), text('attendees', '확인한 직원'), date('on', '알린 날')], { column: 'method', lead: 7, hint: { text: '평가하기 전에는 일정을, 평가한 뒤에는 결과를 직원에게 알립니다. 기록은 3년 이상 보관하세요.', links: [{ href: '/postings?item=risk', label: '게시 현황' }] } }),
  tbm: task('TBM 관리', '회의 주제', '실시하는 날', [text('category', '대분류', '예: 리프트·중량물', 50), long('hazard', '위험요인'), long('action', '예방대책'), long('checks', '당일 확인사항'), long('today', '오늘 할 작업·평소와 다른 작업'), text('attendees', '참석자'), long('found', '새로 찾은 위험·개선할 것')], { equipment: 'optional', hazard: 'found', lead: 1, column: 'category' }),
  'tbm-topics': ledger('TBM 주제', '세부 주제', [pick('category', '대분류', '리프트·중량물', '용접·화재·전기', '도장·화학물질·보호구', '차량 이동·작업장', '아차사고·개선', '기타'), pick('weekday', '하는 요일', '월', '화', '수', '목', '금', '아무 날'), pick('season', '하는 철', '늘', '여름(6~9월)', '겨울(11~3월)'), must(long('hazard', '위험요인')), long('action', '예방대책'), long('checks', '당일 확인사항'), text('words', '위험성평가에서 찾을 말', '쉼표로 나눠 적기. 예: 리프트,깔림')], { column: 'weekday', hint: { text: '요일마다 오래 하지 않은 주제부터 하나씩 골라 TBM에 넣습니다. 내용은 처음 채워 둔 초안이니 우리 작업에 맞게 고치세요. 쓰지 않을 주제는 상태를 종료로 바꾸면 됩니다.', links: [{ href: '/work/tbm', label: 'TBM 관리' }] } }),
  patrol: task('작업장 순회점검', '점검 장소·내용', '점검하는 날', [RESULT, long('hazard', '발견한 위험요인')], { hazard: 'hazard', lead: 3, column: 'result' }),
  'equipment-checks': task('설비별 안전점검', '점검 내용', '점검하는 날', [RESULT, long('hazard', '발견한 위험요인')], { equipment: 'required', hazard: 'hazard', lead: 3, column: 'result' }),
  protective: ledger('보호구 지급', '보호구 이름', [pick('type', '종류', '호흡보호구', '보안경·보안면', '귀마개·귀덮개', '안전장갑', '안전화', '보호복', '기타'), text('person', '받은 직원'), text('amount_text', '수량', '예: 2개', 50), date('on', '나눠 준 날')], { due: '다음 교체일', column: 'person', lead: 14 }),
  emergency: task('비상대응·훈련', '상황·훈련 이름', '훈련·점검하는 날', [pick('type', '상황', '화재', '폭발', '감전', '화학물질 누출', '응급환자', '대피 훈련', '기타'), long('steps', '대응 순서'), text('attendees', '참석자'), long('content', '훈련 결과')], { column: 'type', lead: 30, hint: { text: '작업을 멈추고, 대피하고, 신고하는 순서를 상황마다 적어 둡니다.', links: [{ href: '/postings/contacts', label: '비상연락망' }] } }),
  opinions: task('의견청취·안전회의', '의견·안건', '답하거나 회의할 날', [pick('type', '구분', '직원 의견', '개선 건의', '안전회의'), text('person', '말한 직원·참석자'), long('hazard', '위험요인(있을 때)'), long('answer', '답변·결정한 내용')], { hazard: 'hazard', column: 'type', lead: 7 }),
  contractors: ledger('외주·출입관리', '업체 이름', [text('work', '맡긴 작업'), text('place', '작업하는 곳'), text('person', '담당자'), text('phone', '전화', undefined, 50), date('on', '안전정보 알린 날'), long('caution', '함께 지킬 것')], { due: '계약 끝나는 날', column: 'work' }),
  'work-safety': ledger('작업 안전수칙', '작업 이름', [pick('type', '구분', '화기·용접', '전기', '전기차·하이브리드 고전압', '차량 이동·리프트', '도장·화학물질', '기타'), long('content', '지킬 것'), text('place', '붙인 곳')], { due: '다음 확인일', column: 'type' }),
  'near-miss': task('아차사고·재발방지', '어떤 일이 있었나', '조치 기한', [must(date('on', '일어난 날')), text('place', '장소'), must(long('hazard', '위험요인·원인')), long('action', '재발방지 대책')], { equipment: 'optional', hazard: 'hazard', column: 'place', hint: { text: '사람이 다친 사고는 산업재해에 적습니다.', links: [{ href: '/safety/accidents', label: '산업재해' }] } }),
  'safety-budget': ledger('안전보건 예산 편성·집행', '예산 항목', [text('year', '연도', '예: 2027년', 20), pick('type', '구분', '보호구', '시설 개선', '교육', '점검·진단', '기타'), won('budget', '편성한 금액'), won('spent', '쓴 금액')], { column: 'type' }),
  'safety-review': task('업무수행 평가·이행점검', '평가·점검 내용', '점검하는 날', [text('period', '대상 기간', '예: 2027년 상반기'), text('person', '대상자'), long('content', '결과')], { column: 'period' }),
  'training-files': ledger('종이 서류 보관', '자료 이름', [text('course', '교육 종류'), date('on', '만든 날')], { column: 'course', hint: { text: '서명받은 종이의 보관 위치를 적습니다. 파일은 교육자료·증빙에 올립니다.', links: [{ href: '/training/files', label: '교육자료·증빙' }] } }),
  'work-environment': task('작업환경측정', '측정할 작업', '측정 기한', [text('agency', '측정 기관'), date('on', '측정한 날'), pick('result', '결과', '기준 안', '기준 넘음', '확인 중')], { legal: true, column: 'agency' }),
  'health-checks': task('일반·특수건강진단', '대상 직원·내용', '검진 기한', [pick('type', '구분', '일반', '특수', '배치 전'), text('agency', '검진 기관'), date('on', '검진받은 날')], { legal: true, area: 'health_check', column: 'agency', lead: 30, hint: { text: '글로는 받았는지만 적고, 결과표는 파일로 올립니다. 병명이나 개인별 결과는 적지 마세요.' } }),
  musculoskeletal: task('근골격계 유해요인조사', '조사 이름', '조사 기한', [date('on', '조사한 날')], { legal: true, lead: 60 }),
  msds: ledger('MSDS·유해물질', '제품 이름', [text('place', '쓰는 곳', '예: 도장·샌딩'), text('use', '쓰임', '예: 도료'), text('amount_text', '한 달 사용량', '예: 5 L'), text('maker', '제조사'), long('hazard', '유해성분'), pick('posted', 'MSDS 게시', '게시함', '아직'), date('revised_on', 'MSDS 개정일')], { due: '다음 확인일', column: 'use' }),
  // 04 환경
  'env-manager': ledger('환경기술인 선임', '환경기술인 이름', [pick('type', '분야', '대기', '수질', '기타'), date('on', '임명한 날'), date('reported_on', '신고한 날'), text('agency', '신고한 곳')], { column: 'type', hint: { text: '법정교육 기한은 교육 현황에서 자동으로 계산합니다.', links: [{ href: '/training', label: '교육 현황' }, { href: '/documents/new?template=env_appointment', label: '임명장 만들기' }] } }),
  'air-facility': task('대기배출시설 신고·변경', '신고·변경 내용', '신고 기한', [text('agency', '관할 기관'), text('number', '접수·증명 번호'), date('on', '접수한 날')], { legal: true, equipment: 'optional', column: 'agency' }),
  'air-log': task('방지시설 운영일지', '운영 내용', '작성하는 날', [text('hours', '가동 시간', '예: 09:00~17:00', 50), long('content', '점검·특이사항')], { equipment: 'required', lead: 1, column: 'hours' }),
  'air-measure': task('대기 자가측정', '측정할 배출구', '측정 기한', [text('agency', '측정 대행업체'), date('on', '측정한 날'), pick('result', '결과', '기준 안', '기준 넘음', '확인 중')], { legal: true, equipment: 'optional', column: 'agency' }),
  greenlink: task('IoT·그린링크', '점검·조치 내용', '확인하는 날', [text('partner', '관리 업체'), long('content', '확인한 내용')], { equipment: 'optional', column: 'partner' }),
  filters: task('필터·활성탄 교체', '교체 내용', '교체 예정일', [pick('type', '종류', '필터', '활성탄', '기타'), text('amount_text', '수량', '예: 4장'), text('partner', '교체 업체'), date('on', '교체한 날')], { equipment: 'optional', column: 'type' }),
  waste: task('폐기물·해당 환경업무', '폐기물·업무 내용', '처리 기한', [text('partner', '처리 업체'), text('amount_text', '배출량', '예: 200kg'), date('on', '넘긴 날')], { legal: true, column: 'partner' }),
  // 04 시설·인허가
  equipment: ledger('설비대장', '설비 이름', [pick('type', '종류', '리프트', '도장부스', '압축기·압력용기', '지게차', '검사·측정기기', '방지시설', '소방', '전기', '기타'), text('model', '제조사·모델'), text('number', '관리번호'), text('place', '설치한 곳'), date('on', '설치한 날')], { column: 'type', hint: { text: '여기에 한 번 등록하면 점검, 검사, 수리, 운영일지에서 골라 쓰고 이력이 모두 모입니다.' } }),
  inspections: task('장비검사·정기점검', '검사 이름', '검사 기한', [text('agency', '검사 기관'), date('on', '검사받은 날'), pick('result', '결과', '합격', '불합격', '확인 중')], { legal: true, equipment: 'optional', lead: 30, column: 'agency' }),
  maintenance: task('유지보수·수리이력', '고장·수리 내용', '수리 예정일', [text('partner', '수리 업체'), won('cost', '비용'), date('on', '수리한 날')], { equipment: 'required', column: 'partner' }),
  'fire-electric': task('소방·전기관리', '점검 내용', '점검 기한', [pick('type', '구분', '소방', '전기'), text('partner', '점검 업체'), date('on', '점검한 날')], { legal: true, equipment: 'optional', column: 'type' }),
  'repair-changes': task('정비업 등록·변경', '등록·변경 내용', '신고 기한', [text('agency', '관할 기관'), date('occurred_on', '바뀐 날'), date('on', '접수한 날')], { legal: true, column: 'agency', hint: { text: '등록증은 법인서류에서 바로 보고 인쇄합니다.', links: [{ href: '/corp/papers?kind=repair', label: '정비업 등록증 보기' }] } }),
  technicians: ledger('정비책임자·자격인력', '이름', [must(pick('type', '구분', '정비책임자', '정비요원', '검사원')), must(pick('license', '자격증', '자동차정비기능사', '자동차정비산업기사', '자동차정비기사', '자동차차체수리기능사', '자동차보수도장기능사', '자동차검사기능사', '자동차검사산업기사', '기타')), text('number', '자격증 번호', undefined, 50), date('acquired_on', '자격 취득한 날'), date('on', '선임한 날(정비책임자)'), date('reported_on', '선임 신고한 날'), date('ended_on', '해임한 날·퇴사일'), date('closed_on', '해임 신고한 날'), date('trained_on', '정비기술교육 받은 날')], { due: '다음 정비기술교육 기한', column: 'type', person: '직원', rules: PAGE_RULES.technicians }),
  // 05 거래처·고객
  requests: task('외부기관 요청·회신', '요청한 일', '회신 예정일', [must(text('partner', '요청한 기관', '예: 세무사 사무소')), pick('type', '분야', '법무사', '세무사', '노무사', '변호사', '자동차정비사업조합', '안전보건 전문기관', '환경관리 업체', '검사·측정기관', '소방·전기 업체', '기타'), text('person', '담당자'), date('on', '요청한 날'), pick('fee', '비용', '계약에 포함', '추가 비용 있음', '확인 필요'), long('papers', '보낸 자료'), long('reply', '회신·처리 결과')], { column: 'partner', lead: 7, hint: { text: '맡긴 것만으로는 끝난 일이 아닙니다. 회신이나 완료 자료를 확인한 뒤 완료 처리하세요. 대행해 주는지, 추가 비용이 있는지 모르면 비용을 확인 필요로 두세요. 소송 내용은 여기에 쓰지 말고 법률분쟁에 적으세요.' } }),
  partners: ledger('거래처·담당자·명함', '거래처 이름', [text('person', '담당자'), text('phone', '전화', undefined, 50), text('email', '이메일', undefined, 100), text('biz_no', '사업자등록번호', undefined, 20), text('address', '주소')], { column: 'person' }),
  insurers: ledger('보험사·협력업체', '회사 이름', [pick('type', '구분', '보험사', '협력업체'), text('person', '담당자'), text('phone', '전화', undefined, 50), text('fax', '팩스', undefined, 50)], { due: '계약 끝나는 날', column: 'type' }),
  customers: ledger('고객관리', '고객 이름', [text('phone', '전화', undefined, 50), text('car_no', '차량번호', undefined, 20), text('car', '차종'), text('visited', '최근 방문·정비')], { due: '다음 연락일', column: 'car_no', lead: 7 }),
  leads: task('영업·고객유입', '문의 내용', '다음 연락일', [pick('route', '들어온 경로', '네이버 플레이스', '블로그', '홈페이지', '소개', '보험사', '재방문', '기타'), text('person', '고객 이름'), text('phone', '전화', undefined, 50), must(date('on', '문의받은 날')), pick('outcome', '결과', '상담 중', '입고', '취소')], { column: 'route', lead: 3 }),
  // 06 총무·홍보
  supplies: ledger('비품·소모품', '물품 이름', [pick('type', '구분', '비품', '소모품'), text('amount_text', '수량', '예: 3개', 50), text('place', '둔 곳'), won('amount', '구입 금액'), date('on', '구입한 날')], { due: '다음 구입·점검일', column: 'type', lead: 14 }),
  vehicles: ledger('주차·차량관리', '차량·주차 이름', [pick('type', '구분', '회사 차량', '직원 차량', '주차등록'), text('car_no', '차량번호', undefined, 20), text('user', '운전자', undefined, 50), text('model', '차종', undefined, 50), text('unit', '주차 호수', '예: B100호', 50), text('mobile', '휴대폰번호', '비우면 신청서의 공통 번호를 씁니다', 50)], { due: '보험·등록 만료일', column: 'car_no' }),
  postings: ledger('게시·비치 서류', '서류 이름', [pick('type', '구분', ...POSTING_TYPES), pick('item', '법정 서류', ...POSTING_ITEMS.map((i) => i.label)), text('place', '붙인 곳', '예: 휴게실 게시판'), date('on', '붙인 날'), text('year', '적용 연도', '최저임금만. 예: 2027', 4)], { due: '바꾸거나 뗄 날', column: 'place', lead: 14 }),
  notices: task('사내공지·업무지원', '제목', '알릴 날', [long('content', '내용'), text('target', '대상', '예: 전 직원')], { column: 'target' }),
  promo: ledger('홍보물', '홍보물 이름', [pick('type', '구분', '간판·현수막', '인쇄물', '사진·영상', '기타'), text('place', '둔 곳'), date('on', '만든 날')], { column: 'type' }),
  channels: task('홈페이지·SNS·플레이스', '게시물·작업 내용', '게시 예정일', [pick('type', '채널', '홈페이지', '블로그', '인스타그램', '플레이스', '기타'), text('url', '주소'), date('on', '올린 날')], { column: 'type' }),
} satisfies Record<string, Register>;

export type RegisterKey = keyof typeof REGISTERS;
export const findRegister = (key: string): Register | undefined => (Object.hasOwn(REGISTERS, key) ? REGISTERS[key as RegisterKey] : undefined);
export const registerPath = (key: string) => `/work/${key}`;
export const statusesOf = (r: Register) => (r.kind === 'task' ? (['예정', '진행 중', '보류'] as const) : (['사용 중', '종료'] as const));
