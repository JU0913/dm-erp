// 끌어다 놓은 서류의 글자를 보고 무엇인지, 어느 목록의 어떤 업무인지 고른다. 틀릴 수 있어 저장하기 전에 사람이 본다.
import { checksOf } from '@/config/checks';
import { findRegister, type RegisterKey } from '@/config/registers';
import { carInText, careType } from '@/lib/cars';
import { hasResidentNo } from '@/lib/doc-engine/input';
import { guess } from '@/lib/quick';
import { taxPeriod, taxType } from '@/lib/taxes';
import { isClosed, type WorkData, type WorkRecord } from '@/lib/work';

export type Reading = {
  /** 무슨 서류로 보이는지. 모르면 빈 글. */
  kind: string; menu?: RegisterKey; title: string;
  type?: string; period?: string; amount?: number; on?: string;
  /** 서류에 적힌 회사 차. */
  car?: string;
  /** 돈을 냈거나 일이 끝났다는 서류인지. 고지서·신고서는 아니다. */
  done: boolean;
  /** 다른 화면에서 넣어야 하는 서류. */
  elsewhere?: { href: string; label: string; why: string };
  /** 주민등록번호로 보이는 글자가 있다. */
  resident: boolean;
};
/** 고를 수 있는 업무. 서버가 민감 영역을 뺀 것만 보낸다. */
export type Target = Pick<WorkRecord, 'id' | 'menu' | 'title' | 'status' | 'due_on' | 'done_on' | 'data' | 'equipment_id'> & { files: number };

/** 글자 사이의 빈칸을 없앤다. 숫자 사이의 빈칸은 날짜와 시각이 붙지 않게 남긴다. */
const tight = (s: string) => s.replace(/(?<!\d)[ \t\u00a0]+|[ \t\u00a0]+(?!\d)/g, '');
const iso = (y: string, m: string, d: string) => `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
const real = (day: string) => { const t = new Date(`${day}T00:00:00Z`); return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === day; };
const DAY = /(20\d\d)[년.\-/]{1,2}(1[0-2]|0?[1-9])[월.\-/]{1,2}(3[01]|[12]\d|0?[1-9])(?!\d)/g;

/** 이름이 붙은 금액을 먼저 보고, 없으면 쉼표가 있는 가장 큰 수로 본다. */
export function findAmount(text: string): number | undefined {
  const t = tight(text);
  for (const label of ['납부금액', '납부세액', '납부할세액', '납부하신금액', '수납금액', '결제금액', '승인금액', '합계금액', '총합계', '합계', '총액', '받을금액', '금액']) {
    const hit = t.match(new RegExp(`${label}[^0-9]{0,20}([0-9]{1,3}(?:[,.][0-9]{3})+|[0-9]{4,10})(?![0-9\\-])`));
    const n = hit && Number(hit[1].replace(/[,.]/g, ''));
    if (n && n >= 100) return n;
  }
  const all = [...t.matchAll(/(?<![\d,.])\d{1,3}(?:,\d{3})+(?![\d,])/g)].map((m) => Number(m[0].replace(/,/g, '')));
  return all.length ? Math.max(...all) : undefined;
}
/** 낸 날. 이름이 붙은 날짜가 없으면 오늘까지의 날짜 가운데 가장 늦은 날. 납부기한은 낸 날이 아니다. */
export function findDay(text: string, today: string): string | undefined {
  const t = tight(text);
  const named = t.match(new RegExp(`(?:납?부일자|납부일|납부하신날|납부한날|수납일자?|납부일시|거래일시?|거래일자|결제일시?|승인일시?|검사일자?|점검일자?|발급일자?|작성일자?)[^0-9]{0,8}${DAY.source}`));
  if (named) { const day = iso(named[1], named[2], named[3]); if (real(day) && day <= today) return day; }
  const rest = t.replace(new RegExp(`(?:납부기한|납기|기한)[^0-9]{0,8}${DAY.source}`, 'g'), '');
  return [...rest.matchAll(DAY)].map((m) => iso(m[1], m[2], m[3])).filter((d) => real(d) && d <= today).sort().at(-1);
}
/** 귀속연월. '귀속'이라는 말 옆의 것을 먼저 보고, 없으면 파일 이름의 달을 쓴다. */
export function findPeriod(text: string, name: string, today: string): string | undefined {
  const t = tight(text);
  const near = t.match(/(?:귀속|과세|징수)(?:연월|년월|기간|연도\/?월?)?[^0-9]{0,8}(20\d\d)[년.\-/]?(1[0-2]|0?[1-9])(?!\d)/);
  if (near) return `${near[1]}년 ${Number(near[2])}월분`;
  const file = name.match(/(20\d\d)[-_.]?(1[0-2]|0[1-9])(?!\d)/);
  return (taxPeriod(name, today) ?? taxPeriod(t.match(/20\d\d년?\d{0,2}월?[^\n]{0,3}[12]기(?:예정|확정)?/)?.[0] ?? '', today))?.label
    ?? (file ? `${file[1]}년 ${Number(file[2])}월분` : undefined) ?? taxPeriod(t.match(/20\d\d년\d{1,2}월분/)?.[0] ?? '', today)?.label;
}

const ELSEWHERE: [RegExp, NonNullable<Reading['elsewhere']>][] = [
  [/근로계약서|사직서|급여명세서|임금명세서|주민등록(등본|초본)|가족관계증명/, { href: '/hr/employees', label: '직원명부', why: '개인정보가 든 직원 서류입니다. 직원명부에서 그 직원을 열어 관리하세요.' }],
  [/교육(이수|수료)|이수증|수료증|수료확인|교육일지|참석자명부/, { href: '/training/sessions', label: '교육 기록', why: '교육 서류입니다. 그 교육 기록을 열고 끌어다 놓으세요.' }],
  [/사업자등록증|등기사항(전부|일부)?증명서|법인등기|정관(?!리)/, { href: '/corp/papers', label: '법인서류', why: '법인서류입니다. 법인서류 화면에 끌어다 놓으세요.' }],
  [/통장사본|계좌개설확인/, { href: '/corp/bankbooks', label: '통장사본', why: '통장사본입니다. 통장사본 화면에 끌어다 놓으세요.' }],
];
const PAID = /영수증|부일자|수납일|수납(인|일|확인|필|완료)?|납부(완료|확인서|결과|내역|하신)|이체(확인|결과)|출금/;
const BILL = /고지서|납부서|신고서|접수증/;
const KINDS: [RegExp, string, RegisterKey, boolean][] = [
  [/(국민연금|건강보험|고용보험|산재보험|4대보험|사회보험)/, '4대보험', 'insurance', false],
  [/세금계산서/, '세금계산서', 'sales', false],
  [/물질안전보건자료|MSDS|SafetyDataSheet/i, 'MSDS', 'msds', false],
  [/자동차보험|보험증권|보험가입증명/, '자동차보험 증권', 'car-care', true],
  [/작업환경측정/, '작업환경측정 결과', 'work-environment', false], [/자가측정|대기측정/, '대기 자가측정 성적서', 'air-measure', false],
  [/인계[·.]?인수|폐기물/, '폐기물 처리 서류', 'waste', true], [/정도검사|안전검사|검사(성적서|증명서|결과서|합격증)|리프트.{0,6}점검/, '검사 성적서', 'inspections', false],
  [/소방|소화기/, '소방 점검 서류', 'fire-electric', false], [/임대차계약|(물품|용역|공급|매매)?계약서/, '계약서', 'contracts', false],
  [/매출전표|현금영수증|신용카드|간이영수증|영수증|거래명세(서|표)/, '지출 영수증', 'expenses', true],
];

/** cars: 회사 차의 번호. 서류에 그 번호가 있으면 법인차량 관리내역으로 본다(자동차세는 세금). */
export function readText(text: string, name: string, today: string, cars: { id: string; plate: string }[] = []): Reading {
  const file = tight(name.replace(/\.[^.]*$/, '').replace(/[_-]+/g, ' ')).normalize('NFC');
  const all = `${file}\n${tight(text)}`;
  const base = { amount: findAmount(text), on: findDay(text, today), resident: hasResidentNo(text), title: name.replace(/\.[^.]*$/, '').replace(/_/g, ' ').normalize('NFC').slice(0, 100) };
  const paid = PAID.test(all);
  // 세금은 '세목'이나 제목에 이름이 나온다. 부가가치세는 카드 영수증에도 찍혀 있어 납부 서류일 때만 세금으로 본다.
  const own = taxType(file);
  const inside = own || /홈택스|위택스|이택스|세무서|구청|국세|지방세|세목|귀속/.test(all) ? taxType(text) : undefined;
  // '지방세 납부영수증'처럼 이름이 두루뭉술하면 서류 속 세목을 쓴다.
  const type = own && own !== '기타' ? own : inside ?? own;
  if (type && !/세금계산서/.test(all)) {
    const period = findPeriod(text, name.normalize('NFC'), today);
    return { ...base, kind: `${type} ${paid ? '납부 영수증' : BILL.test(all) ? '고지서·신고서' : '서류'}`, menu: 'taxes', type, period, title: `${period ? `${period} ` : ''}${type} 납부`, done: paid };
  }
  const car = carInText(`${name}\n${text}`, cars);
  if (car) { const what = careType(file) ?? careType(text) ?? '수리'; return { ...base, kind: `법인차량 서류 (${what})`, menu: 'car-care', type: what, car: car.id, title: what, done: true }; }
  for (const [re, elsewhere] of ELSEWHERE) if (re.test(all)) return { ...base, kind: all.match(re)![0], done: false, elsewhere };
  // 파일 이름을 적은 사람의 말이 서류 속 글자보다 믿을 만하다.
  const word = guess(file);
  // '카드 영수증'은 카드 대장이 아니라 지출이다.
  const named = word?.menu === 'cards' && (paid || /전표|합계/.test(all)) ? undefined : word;
  for (const [re, kind, menu, ends] of KINDS) if (re.test(all) && (!named || named.menu === menu || re.test(file))) return { ...base, kind, menu, done: ends || paid, ...(menu === 'car-care' && { type: careType(all), title: careType(all) ?? base.title }) };
  return named ? { ...base, kind: `${findRegister(named.menu)!.label} 서류`, menu: named.menu, done: paid } : { ...base, kind: '', done: false };
}

const words = (s: string) => [...new Set(s.normalize('NFC').split(/[^0-9A-Za-z가-힣]+/).filter((w) => w.length >= 2 && !/^(20\d\d|\d+월분?|납부|서류|사진|스캔|영수증|디엠공업사)$/.test(w)))];
const monthOf = (r: Target, today: string) => taxPeriod(String(r.data.period ?? '') || r.title, today)?.label;
/** 이 서류가 어느 업무의 것인지 점수로 견준다. 끝난 업무에는 파일만 붙일 수 있다. */
export function matchTargets(reading: Reading, name: string, targets: Target[], today: string, text = ''): Target[] {
  const body = tight(text);
  const score = (t: Target) => {
    if (reading.menu && t.menu !== reading.menu) return -1;
    let n = 0;
    if (reading.menu === 'car-care') {
      if (reading.car && t.equipment_id !== reading.car) return -1;
      if (reading.type && t.data.type !== reading.type) return -1;
      if (isClosed(t)) return 0; // 끝난 오일 교환에 새 영수증을 붙이지 않는다
      n += (reading.car ? 3 : 0) + (reading.type ? 1 : 0);
    }
    if (reading.menu === 'taxes') {
      const type = String(t.data.type ?? '') || taxType(t.title);
      if (reading.type && type && type !== reading.type) return -1;
      if (type === reading.type) n += 3;
      const month = monthOf(t, today);
      if (reading.period && month) { if (month !== reading.period) return -1; n += 4; }
    }
    if (reading.amount && t.data.amount === reading.amount) n += 2;
    for (const w of words(t.title)) if (name.normalize('NFC').includes(w)) n += 2; else if (body.includes(w)) n += 1;
    return n ? n + (isClosed(t) ? 0 : 0.5) : 0;
  };
  return targets.map((t) => ({ t, n: score(t) })).filter((x) => x.n >= 2).sort((a, b) => b.n - a.n || (a.t.due_on ?? '9999').localeCompare(b.t.due_on ?? '9999')).map((x) => x.t);
}

/** 서류에서 읽는 칸. 이 밖의 필수 칸이나 설비를 골라야 하는 목록에는 새 기록을 만들지 않는다. */
export const READ_KEYS = ['on', 'amount', 'type', 'period', 'partner'] as const;
export function canMake(menu: RegisterKey): boolean {
  const r = findRegister(menu)!;
  // 법인차량은 서류 넣기 창에서 차와 구분을 고를 수 있다.
  if (r.unit) return true;
  return r.equipment !== 'required' && !r.person && checksOf(menu).length < 2 && r.fields.every((f) => !f.required || f.key === 'on' || f.key === 'amount');
}
/** 결과(합격, 조치 필요 등)를 골라야 끝나는 점검·검사는 파일만으로 끝내지 않는다. */
export const canFinish = (menu: RegisterKey) => findRegister(menu)?.kind === 'task' && !checksOf(menu).length && !findRegister(menu)!.fields.some((f) => f.key === 'result');
/** 비어 있는 칸만 채운다. 사람이 적은 값은 바꾸지 않는다. */
export function fillData(menu: RegisterKey, now: WorkData, read: Partial<Record<(typeof READ_KEYS)[number], string | number | null>>): WorkData {
  const next = { ...now };
  for (const f of findRegister(menu)!.fields) {
    const value = read[f.key as (typeof READ_KEYS)[number]];
    if (value === undefined || value === null || value === '' || (now[f.key] ?? '') !== '') continue;
    if (f.options && !f.options.includes(String(value))) continue;
    next[f.key] = value;
  }
  return next;
}
