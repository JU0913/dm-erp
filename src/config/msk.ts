// 근골격계부담작업 유해요인조사의 기준과 처음에 채워 둘 값.
// 근거(2026-12-24 확인): 산업안전보건기준에 관한 규칙 제656조~제666조, 고용노동부고시 제2020-12호, KOSHA GUIDE E-G-1-2025. 양식은 사용자가 보낸 2026년 양식이다.
export const MSK_CYCLE = 36;

export const PARTS = { neck: '목', shoulder: '어깨', arm: '팔/팔꿈치', hand: '손/손목/손가락', back: '허리', leg: '다리/발' } as const;
export type Part = keyof typeof PARTS;
export const PART_KEYS = Object.keys(PARTS) as Part[];

export const HAZARDS = ['반복동작', '부자연스런 자세', '과도한 힘', '접촉스트레스', '진동', '기타요인'] as const;
export type Hazard = (typeof HAZARDS)[number];

/** 고시의 부담작업 11가지. cause는 원인 칸에 자동으로 넣는 글이다. */
export type Burden = { no: number; short: string; hours: string; count: string; body: string; act: string[]; weight: string[]; parts: Part[]; hazard: Hazard; cause: string; fix: string; figure: FigureKey };
export const BURDENS: Burden[] = [
  { no: 1, short: '키보드·마우스 4시간', hours: '하루에|총 4시간 이상', count: '-', body: '손, 손가락', act: ['집중적인 자료', '입력 작업', '(마우스,', '키보드 사용)'], weight: ['-'], parts: ['hand', 'neck'], hazard: '반복동작', cause: '키보드와 마우스를 하루 4시간 이상 집중해서 써 손가락과 손목을 반복해서 움직임', fix: '화면과 의자 높이를 맞추고 1시간마다 손과 목을 풉니다.', figure: 'stretch' },
  { no: 2, short: '같은 동작 반복', hours: '하루에|총 2시간 이상', count: '-', body: '목, 어깨, 손목,|손, 팔꿈치', act: ['같은 동작', '반복작업'], weight: ['-'], parts: ['shoulder', 'arm', 'hand'], hazard: '반복동작', cause: '어깨, 팔꿈치, 손목으로 같은 동작을 하루 2시간 이상 되풀이함', fix: '두 사람이 번갈아 하고, 전동·에어 공구로 손 반복을 줄입니다.', figure: 'rotate' },
  { no: 3, short: '팔을 들거나 벌림', hours: '하루에|총 2시간 이상', count: '-', body: '어깨, 팔', act: ['· 머리 위의 손', '· 팔꿈치가 몸통', '으로부터 들림', '· 팔꿈치를 몸통', '뒤쪽에 위치'], weight: ['-'], parts: ['shoulder', 'arm'], hazard: '부자연스런 자세', cause: '손을 머리 위로 들거나 팔꿈치를 몸통에서 벌린 자세를 하루 2시간 이상 유지함', fix: '발판이나 리프트로 높이를 맞춰 팔꿈치가 어깨 아래에 오게 합니다.', figure: 'step' },
  { no: 4, short: '목·허리 굽히거나 비틂', hours: '하루에|총 2시간 이상', count: '-', body: '목, 허리', act: ['구부리거나', '비틈'], weight: ['-'], parts: ['neck', 'back'], hazard: '부자연스런 자세', cause: '목이나 허리를 굽히거나 비튼 자세로 하루 2시간 이상 작업함', fix: '작업대나 리프트를 올려 허리를 편 자세로 작업합니다.', figure: 'table' },
  { no: 5, short: '쪼그리거나 무릎 굽힘', hours: '하루에|총 2시간 이상', count: '-', body: '다리, 무릎', act: ['쪼그리고', '앉거나 무릎을', '굽힘'], weight: ['-'], parts: ['leg', 'back'], hazard: '부자연스런 자세', cause: '차량 아래쪽을 작업하느라 쪼그려 앉거나 무릎을 굽힌 자세를 하루 2시간 이상 유지함', fix: '바퀴 달린 낮은 의자나 리프트를 써서 쪼그려 앉지 않습니다.', figure: 'stool' },
  { no: 6, short: '한 손가락 집기 1kg', hours: '하루에|총 2시간 이상', count: '-', body: '손가락', act: ['한 손가락', '집기작업'], weight: ['· 1kg 이상의', '물건', '· 2kg 이상에', '상응하는 힘'], parts: ['hand'], hazard: '과도한 힘', cause: '1kg 이상의 물건을 손가락으로 집거나 2kg 이상의 힘으로 쥐는 일을 하루 2시간 이상 함', fix: '손 전체로 쥐는 손잡이나 집게 공구를 씁니다.', figure: 'tool' },
  { no: 7, short: '한 손으로 4.5kg 쥐기', hours: '하루에|총 2시간 이상', count: '-', body: '손', act: ['물건을 잡는', '작업'], weight: ['· 4.5kg 이상의', '물건', '· 동일한 무게', '의 힘'], parts: ['hand', 'arm'], hazard: '과도한 힘', cause: '4.5kg 이상의 공구나 부품을 한 손으로 들거나 같은 힘으로 쥐는 일을 하루 2시간 이상 함', fix: '공구를 매다는 밸런서를 쓰거나 가벼운 공구로 바꿉니다.', figure: 'tool' },
  { no: 8, short: '25kg 하루 10회 들기', hours: '-', count: '하루에|총 10회 이상', body: '허리', act: ['물건을 드는', '작업'], weight: ['25kg 이상'], parts: ['back'], hazard: '과도한 힘', cause: '25kg 이상의 부품을 하루 10회 이상 사람이 들어 옮김', fix: '운반대차나 호이스트를 쓰고, 없으면 두 사람이 함께 듭니다.', figure: 'cart' },
  { no: 9, short: '10kg 하루 25회 들기', hours: '-', count: '하루에|총 25회 이상', body: '손, 무릎', act: ['· 무릎 아래/어깨', '위에서 들기', '· 팔을 뻗은 상', '태에서 물건을', '드는 작업'], weight: ['10kg 이상'], parts: ['back', 'shoulder', 'leg'], hazard: '과도한 힘', cause: '10kg 이상의 부품을 무릎 아래, 어깨 위 또는 팔을 뻗은 상태에서 하루 25회 이상 듦', fix: '부품을 허리 높이의 선반에 두고, 큰 부품은 두 사람이 함께 듭니다.', figure: 'two' },
  { no: 10, short: '4.5kg 분당 2회 들기', hours: '하루에|총 2시간 이상', count: '분당|2회 이상', body: '허리', act: ['물건을 드는', '작업'], weight: ['4.5kg 이상'], parts: ['back'], hazard: '반복동작', cause: '4.5kg 이상의 물건을 분당 2회 이상 드는 일을 하루 2시간 이상 함', fix: '한 번에 옮길 수 있게 대차를 쓰고 작업 사이에 쉽니다.', figure: 'cart' },
  { no: 11, short: '손·무릎으로 충격', hours: '하루에|총 2시간 이상', count: '시간당|10회 이상', body: '손, 무릎,|팔꿈치', act: ['반복적인 충격'], weight: ['-'], parts: ['hand', 'leg', 'arm'], hazard: '접촉스트레스', cause: '손이나 무릎으로 두드리거나 눌러 충격을 주는 일을 하루 2시간 이상, 시간당 10회 이상 함', fix: '고무망치 같은 도구를 쓰고, 방진장갑과 무릎보호대를 착용합니다.', figure: 'gloves' },
];
export const burden = (no: number) => BURDENS[no - 1];

export const LOADS = ['매우 쉬움', '쉬움', '약간 힘듦', '힘듦', '매우 힘듦'] as const;
export const FREQS = ['3개월마다 (년 2~3회)', '가끔 (하루 또는 주 2~3일에 1회)', '자주 (1일 4시간)', '계속 (1일 4시간 이상)', '초과근무 시간 (1일 8시간 이상)'] as const;
export const KINDS = ['정기', '수시', '최초'] as const;
export const CHANGES = [{ key: 'equip', label: '작업 설비' }, { key: 'amount', label: '작업량' }, { key: 'speed', label: '작업 속도' }, { key: 'duty', label: '업무 변화' }] as const;
export type ChangeKey = (typeof CHANGES)[number]['key'];

/** 조사 대상 부서(2026-12-24 사용자 결정)와 처음에 채워 둘 작업. 이름만 채우고, 부담작업 해당 여부는 조사할 때마다 확인해서 체크한다. */
export const DEPTS: { dept: string; match: string; process: string; job: string; desc: string; units: { name: string; look: number[] }[] }[] = [
  { dept: '판금부', match: '판금', process: '판금공정', job: '차체 판금·교정', desc: '사고 차량의 패널 탈부착, 차체 교정, 용접과 연마', units: [
    { name: '패널·범퍼 탈부착', look: [3, 4, 9] }, { name: '차체 교정·용접', look: [4, 5, 7] }, { name: '그라인딩·연마', look: [2, 7, 11] }] },
  { dept: '도장부', match: '도장', process: '도장공정', job: '차체 도장', desc: '퍼티, 샌딩, 마스킹, 스프레이 도장과 광택', units: [
    { name: '퍼티·샌딩', look: [2, 3, 5] }, { name: '마스킹·세척', look: [4, 5] }, { name: '스프레이 도장', look: [2, 3, 4] }] },
  { dept: '공장장', match: '공장장', process: '정비관리', job: '입고 점검·작업 보조', desc: '입고 차량 상태 확인, 부품 운반, 판금·도장 작업 보조', units: [
    { name: '입고 차량 점검', look: [4, 5] }, { name: '부품 운반·보조', look: [8, 9] }] },
];

// ── REBA(Hignett & McAtamney, 2000) ─────────────────────────
type Choice = { score: number; label: string };
export const REBA = {
  trunk: { label: '몸통', choices: [{ score: 1, label: '똑바로 섬' }, { score: 2, label: '앞이나 뒤로 20° 안' }, { score: 3, label: '앞으로 20~60°, 뒤로 20° 넘게' }, { score: 4, label: '앞으로 60° 넘게' }] as Choice[], adds: [{ key: 'trunkTwist', label: '비틂', score: 1 }, { key: 'trunkSide', label: '옆으로 굽힘', score: 1 }] },
  neck: { label: '목', choices: [{ score: 1, label: '앞으로 20° 안' }, { score: 2, label: '20° 넘게 굽히거나 뒤로 젖힘' }] as Choice[], adds: [{ key: 'neckTwist', label: '비틂', score: 1 }, { key: 'neckSide', label: '옆으로 굽힘', score: 1 }] },
  legs: { label: '다리', choices: [{ score: 1, label: '두 발로 서거나 앉음, 걸음' }, { score: 2, label: '한 발로 서거나 불안정' }] as Choice[], adds: [{ key: 'knee30', label: '무릎 30~60° 굽힘', score: 1 }, { key: 'knee60', label: '무릎 60° 넘게 굽힘(앉은 자세 제외)', score: 2 }] },
  load: { label: '무게·힘', choices: [{ score: 0, label: '5kg 미만' }, { score: 1, label: '5~10kg' }, { score: 2, label: '10kg 넘게' }] as Choice[], adds: [{ key: 'shock', label: '갑작스럽거나 빠른 힘', score: 1 }] },
  upper: { label: '윗팔', choices: [{ score: 1, label: '앞뒤로 20° 안' }, { score: 2, label: '앞으로 20~45°, 뒤로 20° 넘게' }, { score: 3, label: '앞으로 45~90°' }, { score: 4, label: '앞으로 90° 넘게' }] as Choice[], adds: [{ key: 'raised', label: '어깨가 들림', score: 1 }, { key: 'abducted', label: '팔을 옆으로 벌림', score: 1 }, { key: 'leaning', label: '팔을 받치거나 기댐', score: -1 }] },
  lower: { label: '아래팔', choices: [{ score: 1, label: '60~100° 굽힘' }, { score: 2, label: '60° 안 또는 100° 넘게' }] as Choice[], adds: [] as { key: string; label: string; score: number }[] },
  wrist: { label: '손목', choices: [{ score: 1, label: '위아래 15° 안' }, { score: 2, label: '위아래 15° 넘게' }] as Choice[], adds: [{ key: 'wristTwist', label: '옆으로 꺾이거나 비틂', score: 1 }] },
  coupling: { label: '손잡이', choices: [{ score: 0, label: '좋음: 잘 맞는 손잡이' }, { score: 1, label: '보통: 잡을 만함' }, { score: 2, label: '나쁨: 잡기 어려움' }, { score: 3, label: '부적절: 잡을 데가 없음' }] as Choice[], adds: [] as { key: string; label: string; score: number }[] },
} as const;
export type RebaPart = keyof typeof REBA;
export const REBA_PARTS = Object.keys(REBA) as RebaPart[];
export const ACTIVITY = [{ key: 'still', label: '같은 자세를 1분 넘게 유지' }, { key: 'repeat', label: '1분에 4번 넘게 반복' }, { key: 'rapid', label: '자세가 빠르게 크게 바뀌거나 발밑이 불안정' }] as const;
export const REBA_ADDS = [...REBA_PARTS.flatMap((p) => REBA[p].adds.map((a) => a.key)), ...ACTIVITY.map((a) => a.key)] as string[];

// ── 법규 ────────────────────────────────────────────────────
/** 아래 글을 법령 원문과 마지막으로 견주어 본 날. */
export const LAW_CHECKED = '2026-12-24';
export type LawSection = { title: string; law: string; items: string[] };
export const LAWS: LawSection[] = [
  { title: '법적 근거', law: '산업안전보건법 제39조 제1항 제5호 및 제2항', items: ['사업주는 반복작업·과도한 신체부담으로 인한 건강장해를 예방하기 위한 조치를 하여야 한다. 구체적인 조치는 고용노동부령에 따른다.'] },
  { title: '조사대상 및 실시시기', law: '산업안전보건기준에 관한 규칙 제656조·제657조', items: ['실제 작업내용을 고용노동부 고시의 11개 부담작업 기준과 비교하여 대상 여부를 판단한다. 해당 작업 근로자 또는 근로자대표가 조사에 참여해야 한다.', '최초조사: 신설 사업장은 신설일부터 1년 이내. 정기조사: 부담작업이 있는 경우 3년마다.', '수시조사: 임시건강진단 등 질환 발생, 업무상 질병 인정, 해당 신규 작업·설비 도입 또는 작업환경 변경 시 1개월 이내 조사대상·방법을 검토하여 조사한다.', '다만 질환 발생·인정 사유는 최근 1년 내 해당 질환 조사와 개선조치를 모두 한 경우 제외될 수 있다.'] },
  { title: '조사방법 및 사후조치', law: '같은 규칙 제658조~제661조', items: ['현장 작업조건 조사, 근로자 면담, 증상 설문 등을 활용한다. 질환 발생·인정에 따른 수시조사는 고시에서 정한 서식을 활용한다.', '질환 발생 우려가 있는 작업은 작업방법·보조설비 등 개선조치를 하고, 증상 근로자에게 필요한 의학적 조치를 한다. 조사방법·결과와 예방사항을 해당 근로자에게 알린다.'] },
  { title: '추가 예방관리 및 관련 고시', law: '같은 규칙 제662조~제666조 / 고용노동부고시 제2020-12호', items: ['법정 다발 질환 기준(연간 10명 이상 또는 5명 이상이면서 10% 이상)이나 장관의 시행 명령에 해당하면 예방관리 프로그램을 수립·시행한다.', '인력 중량물 취급 시 부담을 줄이고 작업·휴식 배분, 중량 표시 등 해당 예방조치를 적용한다. 고시는 부담작업 11개 기준과 별지 1·2 조사서식을 규정한다.'] },
  { title: '기록 및 보존 권고', law: '안전보건공단 KOSHA GUIDE E-G-1-2025 제10절', items: ['조사결과·증상설문 및 의학적 조치 기록은 5년, 개선계획·결과는 해당 시설·설비가 작업장에 존재하는 동안 보존하는 것을 권고한다. 건강정보는 제한 보관한다.'] },
];
export const COMPLIANCE = [
  { key: 'a660', law: '제660조(통지 및 사후조치)', text: '근골격계질환 징후 발생 시 사업주에게 통지할 수 있고, 적절한 조치를 수행하는가?' },
  { key: 'a661', law: '제661조(유해성 등의 주지)', text: '근골격계부담작업 해당 근로자에 대한 유해성 주지를 하는가?' },
  { key: 'a664', law: '제664조(작업조건)', text: '중량물 취급에 따른 휴식시간 배분 등의 조치가 이루어지는가?' },
  { key: 'a665', law: '제665조(중량의 표시 등)', text: '5kg 이상 중량물 취급에 대한 무게중심 표시를 하는가?\n취급하기 곤란한 물품은 보조도구를 활용하는가?' },
] as const;
export type ComplianceKey = (typeof COMPLIANCE)[number]['key'];

/** 기본으로 들어 있는 흑백 그림. 그리는 법은 src/lib/msk-figures.ts에 있다. */
export const FIGURES = {
  table: '작업 높이 올리기', stool: '낮은 이동의자 쓰기', step: '발판으로 어깨 아래에서', two: '두 사람이 함께 들기', cart: '대차로 옮기기',
  tool: '매다는 공구 쓰기', gloves: '방진장갑·무릎보호대', rotate: '번갈아 하고 쉬기', stretch: '작업 전후 스트레칭',
} as const;
export type FigureKey = keyof typeof FIGURES;
