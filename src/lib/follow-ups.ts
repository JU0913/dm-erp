// 어떤 것을 등록하면 뒤따라 해야 하는 일. 기록을 채우면 저절로 사라진다. 직원의 입사·퇴사는 leaving.ts에 있다.
// 법정 기한 확인(2026-12-30): 변경등기 2주(상법 제183조·제317조④), 환경기술인을 바꿀 때 5일(대기환경보전법 시행령 제39조),
// 사업자등록 정정은 지체 없이(부가가치세법 시행령 제14조), 세금계산서는 늦어도 다음 달 10일(부가가치세법 제34조).
// legal: false인 것은 법에 날짜가 없어 회사에서 놓치지 않으려고 정한 날이다.
import { CHECKS, checkDef, type CheckKey } from '@/config/checks';
import { findRegister, registerPath } from '@/config/registers';
import { counts, type Accident } from '@/lib/accidents';
import { addDays, addMonths, formatDay } from '@/lib/dates';
import { isOff, planCells, type GoalPlan, type Source } from '@/lib/goal-plan';
import { newCheckHref } from '@/lib/checks';
import type { Paper } from '@/lib/papers';
import { postingRows } from '@/lib/postings';
import { isPlain } from '@/lib/tbm';
import { workday, type Risk, type Routine } from '@/lib/tasks';
import { checkOf, dayOf, isClosed, ofMenu, seoulDay, workHref, type WorkRecord } from '@/lib/work';

/** 이 기능을 넣기 전의 기록까지 밀린 일로 만들지 않는다. */
export const SINCE = '2026-12-01';
export type Profile = { id: string; effective_from: string; legal_name: string; hq_address: string; ceo_name: string };
type Person = { id: string; name: string; left_on: string | null };
export type FollowInput = {
  records: WorkRecord[]; accidents: Accident[]; profiles: Profile[]; people: Person[];
  /** 볼 수 있게 지정받지 않았으면 null. */
  papers: Pick<Paper, 'id' | 'employee_id' | 'kind' | 'contract_type' | 'signed_on' | 'delivered_on' | 'start_on' | 'end_on'>[] | null;
  plan: { year: number; plan: GoalPlan; sources: Record<string, Source> } | null;
  today: string; holidays: { has(day: string): boolean };
};
const text = (r: WorkRecord, key: string) => (typeof r.data[key] === 'string' ? (r.data[key] as string).trim() : '');
const NO_ACTION = /^(없음|없다|없습니다|해당 ?없음|이상 ?없음|-)\.?$/;
/** 다음 날짜를 잡아 두지 않으면 잊기 쉬운 설비. 점검 주기는 정하지 않는다. */
const WATCHED = ['리프트', '도장부스', '압축기·압력용기', '지게차', '검사·측정기기'];

export function followUps({ records, accidents, profiles, people, papers, plan, today, holidays }: FollowInput): Routine[] {
  const make = (r: { key: string; title: string; from: string; due: string; href: string; label: string; guide: string; risk?: Risk; clears?: string; legal?: boolean; menu?: string }): Routine => {
    const by = workday(r.due, -1, holidays);
    return { risk: '보통', ...r, key: `follow:${r.key}`, by, from: r.from > by ? by : r.from, recorded: Boolean(r.clears) };
  };
  const linked = (r: WorkRecord) => records.some((x) => x.source_id === r.id);
  const list: Routine[] = [];

  for (const r of ofMenu(records, 'officers')) {
    const on = text(r, 'appointed_on');
    if (isClosed(r) || on < SINCE || text(r, 'registered_on')) continue;
    list.push(make({ key: `officer:${r.id}`, title: `임원 변경등기 · ${text(r, 'position') || '임원'}`, risk: '높음', from: on, due: addDays(on, 14), href: `${workHref(r)}&edit`, label: '임원 기록 열기', menu: 'registry-changes', legal: true,
      clears: '임원 기록에 등기한 날을 적으면', guide: `취임한 날(${formatDay(on)})부터 2주 안에 본점 관할 등기소에 변경등기를 합니다. 같은 사람이 다시 맡는 중임도 등기합니다. 늦으면 대표이사에게 과태료가 나올 수 있습니다.` }));
  }
  for (const r of ofMenu(records, 'env-manager')) {
    const on = text(r, 'on');
    if (isClosed(r) || on < SINCE || text(r, 'reported_on')) continue;
    list.push(make({ key: `env:${r.id}`, title: '환경기술인 임명 신고', risk: '높음', from: on, due: addDays(on, 5), href: `${workHref(r)}&edit`, label: '환경기술인 기록 열기', legal: true,
      clears: '환경기술인 기록에 신고한 날을 적으면', guide: '환경기술인을 바꿀 때는 바꿀 사유가 생긴 날부터 5일 안에 새로 임명합니다. 임명했으면 관할 구청에 바로 신고하고, 신고한 날과 신고한 곳을 적으세요.' }));
  }
  // 매출은 여러 건이라 발생한 달마다 하나로 묶는다.
  const bills = Map.groupBy(ofMenu(records, 'sales').filter((r) => r.data.type === '매출' && r.data.invoice === '아직' && text(r, 'on') >= SINCE), (r) => text(r, 'on').slice(0, 7));
  for (const [month, rows] of bills) {
    list.push(make({ key: `invoice:${month}`, title: `${Number(month.slice(5))}월 매출 세금계산서 발행 (${rows.length}건)`, risk: '높음', from: rows.map((r) => text(r, 'on')).sort()[0], due: `${addMonths(`${month}-01`, 1).slice(0, 7)}-10`, href: `${registerPath('sales')}?m=${month}`, label: '매출 보기', menu: 'sales', legal: true,
      clears: "매출 기록의 세금계산서를 '발행·받음'이나 '해당 없음'으로 모두 바꾸면", guide: `${rows.map((r) => r.title).join(', ')}. 세금계산서는 거래한 때에 발행하는 것이 원칙이고, 한 달 치를 모아 발행해도 늦어도 다음 달 10일까지입니다. 완료한 기록이면 완료를 취소하고 고치세요.` }));
  }

  // 회사 정보가 바뀌면 알릴 곳이 많다. 처음 넣은 정보는 바뀐 것이 아니다.
  const versions = [...profiles].sort((a, b) => a.effective_from.localeCompare(b.effective_from));
  versions.forEach((p, i) => {
    const old = versions[i - 1];
    if (!old || p.effective_from < SINCE) return;
    const changed = ([['legal_name', '회사 이름'], ['hq_address', '본점 주소'], ['ceo_name', '대표이사']] as const).filter(([k]) => old[k].trim() && p[k].trim() && old[k].trim() !== p[k].trim()).map(([, name]) => name);
    if (!changed.length) return;
    const what = changed.join('·');
    const base = { from: p.effective_from, href: '/corp/profile', label: '법인정보 열기', risk: '높음' as const };
    list.push(
      make({ ...base, key: `corp-register:${p.id}`, title: `${what} 변경등기`, due: addDays(p.effective_from, 14), legal: true, menu: 'registry-changes', guide: `${what}이(가) ${formatDay(p.effective_from)}에 바뀌었습니다. 바뀐 날부터 2주 안에 관할 등기소에 변경등기를 합니다. 이미 했으면 등기한 날로 처리하세요.` }),
      make({ ...base, key: `biz-register:${p.id}`, title: `${what} 사업자등록 정정신고`, due: addDays(p.effective_from, 21), legal: true, menu: 'taxes', guide: '사업자등록은 바뀐 뒤 지체 없이 정정신고를 합니다. 법에 정한 날수는 없어, 등기를 마치고 바로 하도록 3주로 잡았습니다. 홈택스나 세무서에서 합니다.' }),
      make({ ...base, key: `notify:${p.id}`, title: `${what} 바뀐 것 알리기`, risk: '보통', due: addDays(p.effective_from, 30), legal: false, guide: '구청(정비업 등록, 대기배출시설 신고), 4대보험, 은행·카드사, 보험사, 건물 관리실, 거래처, 네이버 플레이스와 블로그에 알렸는지 하나씩 확인하세요. 법정 기한이 따로 있을 수 있으니 구청에는 먼저 물어보세요.' }),
    );
  });

  // 점검에서 문제를 찾았는데 이어진 조치가 없는 것.
  const FIX = ['조치 필요', '불합격', '기준 넘음'];
  for (const r of records) {
    const found = r.menu === 'tbm' && isClosed(r) ? text(r, 'found') : r.menu === 'opinions' ? text(r, 'hazard') : '';
    if (!(FIX.includes(String(r.data.result)) || (found && !NO_ACTION.test(found))) || dayOf(r) < SINCE || linked(r) || (r.menu === 'tbm' && isPlain(r))) continue;
    // 건강진단처럼 지정받은 사람만 보는 기록은 내용이 개선조치로 옮겨 가지 않게 그 기록만 연다.
    const area = findRegister(r.menu)?.area;
    if (area) {
      list.push(make({ key: `fix:${r.id}`, title: `${findRegister(r.menu)!.label} 뒤 조치하기`, risk: '높음', from: dayOf(r), due: addDays(dayOf(r), 7), href: workHref(r), label: '기록 열기', menu: r.menu, legal: false, guide: '결과에 조치가 필요하다고 적혀 있습니다. 검진기관의 의견을 확인하고, 조치를 마치면 처리한 날로 기록하세요. 기한은 법에 정한 것이 아니라 일주일로 잡았습니다.' }));
      continue;
    }
    list.push(make({ key: `fix:${r.id}`, title: `조치하기 · ${r.title}`, risk: '높음', from: dayOf(r), due: addDays(dayOf(r), 7), href: `${registerPath('risk-actions')}?new&from=${r.id}`, label: '개선조치 만들기', menu: 'risk-actions', legal: false,
      guide: `${formatDay(dayOf(r))} 기록에 ${found ? '새로 찾은 위험이 있습니다' : `'${r.data.result}'(으)로 적혀 있습니다`}. 개선조치를 만들면 이 할 일은 사라지고 조치 기한이 할 일에 나옵니다. 그 자리에서 바로 고쳤으면 완료로 처리하세요. 기한은 법에 정한 것이 아니라 일주일로 잡았습니다.` }));
  }
  // 설비를 새로 넣었거나 검사를 마쳤는데 다음 날짜가 없는 것.
  const inspected = ofMenu(records, 'inspections', 'equipment-checks');
  for (const r of ofMenu(records, 'equipment')) {
    const on = seoulDay(r.created_at);
    if (isClosed(r) || on < SINCE || !WATCHED.includes(String(r.data.type)) || inspected.some((x) => x.equipment_id === r.id)) continue;
    list.push(make({ key: `equip:${r.id}`, title: `점검 일정 잡기 · ${r.title}`, from: on, due: addDays(on, 14), href: `${registerPath('inspections')}?new`, label: '검사 예정 넣기', legal: false,
      clears: '장비검사나 설비별 안전점검에서 이 설비를 골라 등록하면', guide: '설비대장에 새로 넣은 설비입니다. 마지막 점검일과 성적서를 보고 다음 점검 날짜를 등록하세요.' }));
  }
  for (const check of (Object.keys(CHECKS) as CheckKey[]).filter((k) => checkDef(k).fields.some((f) => f.key === 'cycle'))) {
    const mine = ofMenu(records, checkDef(check).menu).filter((r) => checkOf(r) === check);
    const seen = new Set<string>();
    for (const r of mine.filter(isClosed).sort((a, b) => dayOf(b).localeCompare(dayOf(a)))) {
      const unit = r.equipment_id ?? r.title;
      if (seen.has(unit)) continue;
      seen.add(unit);
      if (dayOf(r) < SINCE || mine.some((x) => !isClosed(x) && (x.equipment_id ?? x.title) === unit)) continue;
      list.push(make({ key: `next:${r.id}`, title: `다음 날짜 정하기 · ${r.title}`, from: dayOf(r), due: addDays(dayOf(r), 14), href: newCheckHref(check), label: '다음 예정 넣기', legal: false,
        clears: `다음 ${checkDef(check).label} 예정을 등록하면`, guide: `${formatDay(dayOf(r))}에 마쳤는데 다음 예정이 없습니다. 성적서에 적힌 다음 기한을 보고 예정을 넣으세요.` }));
    }
  }

  for (const a of accidents) {
    if (!counts(a) || a.absence === '3일 미만' || a.occurred_on < SINCE || ofMenu(records, 'risk-assessments').some((r) => text(r, 'on') >= a.occurred_on)) continue;
    list.push(make({ key: `accident-risk:${a.id}`, title: '수시 위험성평가 하기', risk: '높음', from: a.occurred_on, due: addDays(a.occurred_on, 7), href: `${registerPath('risk-assessments')}?new`, label: '평가표 쓰기', legal: true,
      clears: '사고 뒤에 평가한 날이 적힌 평가표를 등록하면', guide: '쉬어야 할 만큼 다친 사고가 나면 그 작업을 다시 시작하기 전에 위험성평가를 다시 합니다. 날짜는 일주일로 잡았지만, 작업을 먼저 시작한다면 그 전에 하세요.' }));
  }

  // 정기평가는 매년 한 번 이상(사업장 위험성평가에 관한 지침, 2026년 11월 개정). 기록이 하나도 없으면 언제가 1년인지 몰라 만들지 않는다.
  const last = ofMenu(records, 'risk-assessments').map((r) => text(r, 'on')).filter((on) => on && on <= today).sort().at(-1);
  if (last) {
    const due = addMonths(last, 12);
    list.push(make({ key: `yearly-risk:${last.slice(0, 7)}`, title: '정기 위험성평가 하기', risk: '높음', from: addDays(due, -30), due, href: `${registerPath('risk-assessments')}?new`, label: '평가표 쓰기', legal: true,
      clears: '새로 평가한 날이 적힌 평가표를 등록하면', guide: `마지막으로 평가한 날이 ${formatDay(last)}입니다. 정기평가는 매년 한 번 이상 합니다.` }));
  }

  if (papers) {
    const byId = new Map(people.map((p) => [p.id, p]));
    const contracts = papers.filter((p) => p.kind === 'contract');
    for (const c of contracts) {
      const person = byId.get(c.employee_id);
      if (!person || person.left_on || !c.end_on || c.end_on < SINCE || contracts.some((x) => x.employee_id === c.employee_id && (x.start_on ?? '') > (c.start_on ?? ''))) continue;
      list.push(make({ key: `contract-end:${c.id}`, title: `근로계약 끝남: 이어갈지 정하기 · ${person.name}`, risk: '높음', from: addDays(c.end_on, -30), due: c.end_on, href: `/hr/employees?id=${person.id}&tab=papers`, label: '근로계약 보기', legal: false,
        clears: '새 근로계약서를 등록하거나 퇴사를 적으면', guide: `${formatDay(c.end_on)}에 계약이 끝납니다. 이어서 일하면 새 계약서를 쓰고, 끝내면 퇴사를 등록하세요.` }));
    }
    const waiting = contracts.filter((c) => c.signed_on && c.signed_on >= SINCE && !c.delivered_on && byId.has(c.employee_id) && !byId.get(c.employee_id)!.left_on).sort((a, b) => a.signed_on!.localeCompare(b.signed_on!));
    if (waiting.length) list.push(make({ key: `deliver:${waiting[0].id}`, title: `근로계약서 1부 주기 (${waiting.length}명)`, risk: '높음', from: waiting[0].signed_on!, due: addDays(waiting[0].signed_on!, 3), href: '/hr/papers?f=copy', label: '줄 직원 보기', legal: true,
      clears: '직원의 근로계약서에 1부 준 날을 모두 적으면', guide: '근로계약서는 쓰면 바로 직원에게 1부를 줘야 합니다. 받았다는 서명을 받아 두세요.' }));
  }

  const missing = postingRows(records, today).filter((r) => r.state === 'missing' && r.item.key !== 'wage');
  if (missing.length) {
    const month = today.slice(0, 7);
    list.push(make({ key: `postings:${month}`, title: `게시·비치 서류 확인 (기록 없는 것 ${missing.length}가지)`, from: `${month}-01`, due: addDays(addMonths(`${month}-01`, 1), -1), href: '/postings', label: '게시·비치 서류 열기', legal: true,
      clears: '서류마다 붙인 날을 적으면', guide: `${missing.map((r) => r.item.label).join(', ')}. 이미 붙여 두었으면 붙인 날만 적으면 됩니다. 남은 것이 있으면 달마다 다시 알립니다.` }));
  }
  if (plan) {
    const q = Math.floor((Number(today.slice(5, 7)) - 1) / 3);
    const left = plan.plan.rows.filter((row) => !isOff(row) && plan.sources[row.key]?.counts !== null).filter((row) => { const c = planCells(row, plan.sources[row.key], plan.year, today)[q]; return c.planned && !c.mark; });
    const start = `${plan.year}-${String(q * 3 + 1).padStart(2, '0')}-01`;
    if (left.length) list.push(make({ key: `plan:${plan.year}-${q + 1}`, title: `${q + 1}분기 안전보건 계획 마치기 (${left.length}가지 남음)`, from: addDays(addMonths(start, 3), -31), due: addDays(addMonths(start, 3), -1), href: `/safety/goals/plan?y=${plan.year}`, label: '세부추진계획 열기', legal: false,
      clears: '계획한 일을 모두 하거나 실적을 적으면', guide: `${left.map((r) => r.title).join(', ')}` }));
  }
  return list;
}
