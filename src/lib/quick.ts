// 빠른 업무등록에서 적은 이름을 보고 들어갈 목록을 고른다. 맞지 않으면 사람이 바꾼다.
import { checksOf, type CheckKey } from '@/config/checks';
import { registerPath, type RegisterKey } from '@/config/registers';
import { CARE_PATH } from '@/config/cars';
import { QUICK_MENUS } from '@/lib/work';

type Rule = [RegExp, RegisterKey, CheckKey?];
/** 위에서부터 먼저 맞는 것을 쓴다. 좁은 말을 위에 둔다. */
const RULES: Rule[] = [
  [/정비업.*(등록|변경|신고)/, 'repair-changes'], [/등기|임원.*(변경|선임)|중임/, 'registry-changes'], [/주주총회|주총|이사회/, 'meetings'], [/소송|분쟁|내용증명|조정 ?기일/, 'disputes'],
  [/법인 ?차|회사 ?차|(자동차|차량) ?보험|오일 ?교환|타이어 ?교체/, 'car-care'],
  [/4대 ?보험|건강보험|국민연금|고용보험|산재보험|(취득|상실) ?신고/, 'insurance'], [/부가세|부가가치세|원천세|지방소득세|법인세|주민세|세무|세금 ?(신고|납부)/, 'taxes'],
  [/세금계산서|미수금|입금|매출|매입|수금/, 'sales'], [/결산|자금 ?계획/, 'closing'], [/대출|이자/, 'loans'], [/카드/, 'cards'], [/월세|관리비|렌탈|통신비/, 'fixed-costs'], [/지출|결제|대금/, 'expenses'],
  [/작업환경 ?측정/, 'work-environment'], [/특수 ?건강진단|특수 ?검진/, 'health-checks', 'special'], [/배치 ?전/, 'health-checks', 'placement'], [/건강진단|건강검진|검진/, 'health-checks', 'general'], [/근골격/, 'musculoskeletal'], [/MSDS|물질안전/i, 'msds'],
  [/TBM/i, 'tbm'], [/순회/, 'patrol'], [/훈련|대피|비상대응/, 'emergency'], [/아차사고/, 'near-miss'], [/평가담당자/, 'risk-training'], [/평가 ?회의/, 'risk-meetings'], [/위험성 ?평가/, 'risk-assessments'], [/보호구|안전화|마스크|방독/, 'protective'], [/의견|건의/, 'opinions'],
  [/자가 ?측정|대기 ?측정/, 'air-measure'], [/그린링크|IoT/i, 'greenlink'], [/필터|활성탄/, 'filters'], [/폐기물|폐유|폐페인트|올바로/, 'waste'], [/배출시설/, 'air-facility'], [/환경기술인/, 'env-manager'],
  [/소방|소화기/, 'fire-electric', 'fire'], [/전기 ?(안전)?점검|전기안전/, 'fire-electric', 'electric'], [/압력용기|콤프레[샤서]/, 'inspections', 'pressure'], [/정도 ?검사/, 'inspections', 'precision'], [/수리|고장|보수/, 'maintenance'], [/리프트/, 'inspections', 'lift'], [/장비.*(검사|점검)/, 'inspections', 'precision'],
  [/개선 ?조치|재발 ?방지/, 'risk-actions'], [/인허가|증명서 ?갱신/, 'permits'], [/계약|임대차/, 'contracts'],
  [/블로그|인스타|홈페이지|플레이스|SNS/i, 'channels'], [/간판|현수막|전단/, 'promo'], [/공지|안내문/, 'notices'], [/비품|소모품/, 'supplies'], [/주차|차량 ?(보험|검사|등록)/, 'vehicles'], [/문의|상담|견적/, 'leads'],
];
export const guess = (title: string): { menu: RegisterKey; check?: CheckKey } | undefined => { const hit = RULES.find(([re]) => re.test(title)); return hit && { menu: hit[1], check: hit[2] }; };

export const isQuick = (menu: RegisterKey) => QUICK_MENUS.includes(menu);
/** 꼭 적을 칸이 더 있는 목록은 이름과 날짜를 채운 등록 화면으로 보낸다. */
export function openHref(menu: RegisterKey, title: string, due: string): string {
  if (menu === 'car-care') return `${CARE_PATH}?${new URLSearchParams({ title, next: due })}`;
  const found = guess(title);
  const check = found?.menu === menu && found.check && checksOf(menu).includes(found.check) ? found.check : undefined;
  return `${registerPath(menu)}?${new URLSearchParams({ new: '', ...(check && { check }), title, due })}`;
}
