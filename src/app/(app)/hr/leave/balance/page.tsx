import type { Metadata } from 'next';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { input } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import {
  anniversaryDays, CODE_LABEL, describeGrant, FIRST_YEAR, formatDays, grantTotal, isExempt, LAST_YEAR, priorAccruals, readPeriod, splitLeave, suggestGrant, summarize, type Entry, type Grant, type LeaveEmployee, type LeaveSplit, type Usage,
} from '@/lib/leave';
import { readEarlyLeaveDays, readEmployees, readEntries, readGrants, readHolidays } from '@/lib/leave-data';
import { createClient } from '@/lib/supabase/server';
import { confirmSuggested, saveGrant, setExempt } from '../actions';
import { LeaveHeader, Stepper } from '../leave-header';

export const metadata: Metadata = { title: '남은 연차 | 디엠 ERP' };
const PATH = '/hr/leave/balance';
type Params = Promise<{ y?: string; id?: string }>;
type Person = { employee: LeaveEmployee; grant?: Grant; usage: Usage; mine: Entry[]; left?: number; split?: LeaveSplit; expired: number;
  /** 오늘(그 해가 시작 전이면 1월 1일) 실제로 남아 있는 일수. 앞으로 쓸 계획은 빼지 않는다. */
  now?: number;
  /** 2026년에 생긴 월차 수. 쓴 일수를 아직 안 적었으면 needsPrior. */
  prior: number; needsPrior: boolean };

const GRANT_FIELDS = [
  ['regular', '정기 연차', '1월 1일에 생기는 일수'],
  ['monthly', '월차', '입사 1년 미만. 매달 개근하면 1일씩, 올해 생기는 개수'],
  ['carried', '이월', '작년에서 넘어온, 아직 쓸 수 있는 일수'],
  ['adjustment', '조정', '직원과 합의해 더하거나(1) 뺄(-1) 일수. 작년에 쓴 연차는 넣지 않습니다'],
] as const;

function GrantForm({ employee, grant, year }: { employee: LeaveEmployee; grant?: Grant; year: number }) {
  const suggested = suggestGrant(employee, year);
  const legal = anniversaryDays(employee, year);
  const prior = priorAccruals(employee, year);
  const priorUsed = grant?.prior_used ?? (grant && grant.carried > 0 && grant.carried <= prior.length ? prior.length - grant.carried : '');
  const values: Record<string, number | string | null> = { carried: 0, adjustment: 0, note: '', ...suggested, ...grant };
  return (
    <section className="border-t border-stone-200 pt-5">
      <h3 className="mb-2 font-semibold">{year}년 부여 일수</h3>
      <p className="mb-4 rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">
        {employee.hired_on} 입사 기준 계산값은 정기 {formatDays(suggested.regular)}, 월차 {formatDays(suggested.monthly)}입니다.
        {!grant && ' 확인한 뒤 저장해야 남은 연차가 계산됩니다.'}
      </p>
      {legal && legal.days > (grant ? grant.regular + grant.adjustment : suggested.regular) && (
        <p className="mb-4 text-sm text-stone-500">
          회계연도 기준이라 {year}년은 위 계산값을 씁니다. 퇴직 정산 참고: 입사일 기준으로는 {legal.day}에 {formatDays(legal.days)}입니다.
        </p>
      )}
      <SaveForm action={saveGrant} submitLabel={grant ? '저장' : '이대로 확정'}>
        <input type="hidden" name="id" value={employee.id} />
        <input type="hidden" name="year" value={year} />
        {prior.length > 0 && (
          <div id="prior" className="scroll-mt-20 space-y-1.5 rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm">
            <label className="block space-y-1.5 font-medium"><span>2026년에 쓴 월차(일)</span>
              <input name="prior_used" inputMode="decimal" defaultValue={priorUsed} placeholder="예: 9 (하나도 안 썼으면 0)" aria-describedby="prior-hint" className={input} />
            </label>
            <p id="prior-hint" className="text-stone-600">
              2026년에 매달 개근했으면 월차가 {prior.length}일 생겼습니다({formatDay(prior[0])}~{formatDay(prior.at(-1)!)}). 엑셀 대장에서 쓴 일수를 그대로 적으세요. 남았으면 자동으로 더하고, 더 썼으면 추가 휴무로 표시합니다.
            </p>
          </div>
        )}
        {GRANT_FIELDS.filter(([key]) => key !== 'carried' || prior.length === 0).map(([key, label, hint]) => (
          <div key={key} className="space-y-1.5 text-sm">
            <label className="block space-y-1.5 font-medium"><span>{label}(일)</span>
              <input name={key} inputMode="decimal" defaultValue={values[key] ?? ''} aria-describedby={`${key}-hint`} className={input} />
            </label>
            <p id={`${key}-hint`} className="text-stone-500">{hint}</p>
          </div>
        ))}
        <label className="block space-y-1.5 text-sm font-medium"><span>메모</span><input name="note" maxLength={200} defaultValue={values.note ?? ''} className={input} /></label>
      </SaveForm>
    </section>
  );
}

function Detail({ person: { employee, grant, usage, mine, left, split, expired, now, prior, needsPrior }, year, isAdmin, earlyLeave, today }: { person: Person; year: number; isAdmin: boolean; earlyLeave: number; today: string }) {
  const exempt = isExempt(employee);
  const days = mine.filter((e) => e.code !== '조').sort((a, b) => a.work_date.localeCompare(b.work_date));
  const before = today < `${year}-01-01`;
  const early = `조기퇴근 ${usage.count.조}회`;
  const nowLabel = before ? '1월 1일에 남은 연차' : '지금 남은 연차';
  const facts: [string, string][] = exempt ? [['조기퇴근', `${usage.count.조}회 (연차에서 빼지 않음)`]] : left === undefined || now === undefined ? [
    ['받은 연차', '확정 전'], ['남은 연차', '부여를 확정하면 나옵니다'], ['조기퇴근', `${usage.count.조}회`],
  ] : [
    [`${year}년에 받는 연차`, `${formatDays(grantTotal(grant!))} (${describeGrant(grant!)})`],
    ['이미 쓴 연차', formatDays(usage.used)],
    [nowLabel, formatDays(Math.max(0, now))],
    ['쓰기로 정한 연차', `${formatDays(usage.planned)}${earlyLeave ? ` (${early} 포함)` : ''}`],
    ['계획대로 쓰면 연말에', left < 0 ? `0일 남고, 추가 휴무 ${formatDays(-left)}` : `${formatDays(left)} 남음`],
  ];
  const over = grant?.prior_used != null ? grant.prior_used - prior : 0;
  if (!exempt && over > 0) facts.push(['2026년 추가 휴무', `${formatDays(over)} (생긴 월차 ${prior}일보다 더 쉰 날. ${year}년 연차에서 빼지 않음)`]);
  if (!exempt && !earlyLeave && left !== undefined) facts.push(['조기퇴근', `${usage.count.조}회 (연차에서 빼지 않음)`]);
  // 월차와 연차의 끝나는 날이 다른 해에는 따로 보여준다.
  const pools = split && split.until < `${year}-12-31` ? [
    { name: '월차', pool: split.old, until: split.until }, { name: '연차', pool: split.annual, until: `${year}-12-31` },
  ] : [];
  return (
    <div className="space-y-6">
      <div>
        <h2 className="mb-1 text-lg font-bold">{employee.name}</h2>
        {exempt && <p className="mb-2 text-sm text-stone-600">연차 대상이 아닙니다. 조기퇴근과 근무 기록만 남깁니다.</p>}
        <dl className="divide-y divide-stone-100 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5"><dt className="text-stone-500">{label}</dt>
              <dd className={label === nowLabel ? 'font-semibold' : undefined}>{value}</dd></div>
          ))}
        </dl>
        {needsPrior && (
          <p role="alert" className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
            2026년에 생긴 월차 {prior}일은 위 숫자에 <strong>들어 있지 않습니다.</strong> 며칠을 썼는지 아직 입력하지 않아서, 할 일에 월차 촉구서가 나옵니다. 아래 &lsquo;2026년에 쓴 월차&rsquo;를 입력하세요.
          </p>
        )}
      </div>
      {pools.length > 0 && (
        <section>
          <h3 className="mb-2 font-semibold">언제까지 써야 하나</h3>
          <table className="w-full text-sm">
            <thead className="text-left text-stone-500"><tr><th className="py-1.5 font-medium">종류</th><th className="font-medium">받는 일수</th><th className="font-medium">쓴·쓸 일수</th><th className="font-medium">남음</th><th className="font-medium">쓸 수 있는 날</th></tr></thead>
            <tbody>{pools.map(({ name, pool, until }) => (
              <tr key={name} className="border-t border-stone-100">
                <th scope="row" className="py-2 text-left font-medium">{name}</th><td>{formatDays(pool.granted)}</td><td>{formatDays(pool.used + pool.planned)}</td>
                <td>{formatDays(Math.max(0, pool.granted - pool.used - pool.planned))}</td><td>{Number(until.slice(5, 7))}월 {Number(until.slice(8))}일까지</td>
              </tr>
            ))}</tbody>
          </table>
          {expired > 0 && <p className="mt-2 text-sm text-red-700">월차 {formatDays(expired)}은 {formatDay(split!.until)}에 끝났습니다. 촉구 절차를 마치지 않았으면 수당을 줘야 합니다.</p>}
        </section>
      )}
      <section>
        <h3 className="mb-2 font-semibold">쉰 날</h3>
        {days.length === 0 ? <p className="text-sm text-stone-500">연차, 반차, 공가, 결근 기록이 없습니다.</p> : (
          <ul className="space-y-1 text-sm">{days.map((e) => <li key={e.work_date}>{e.work_date} {CODE_LABEL[e.code]}</li>)}</ul>
        )}
      </section>
      {isAdmin && !exempt && <GrantForm key={`${employee.id}-${year}`} employee={employee} grant={grant} year={year} />}
      {isAdmin && (
        <ConfirmButton key={`${employee.id}-${exempt}`} action={setExempt} id={`${employee.id}|${exempt ? 'no' : 'yes'}`} tone="secondary" label={exempt ? '연차 대상에 넣기' : '연차 대상에서 빼기'}
          question={exempt ? undefined : `${employee.name} 님을 연차 계산에서 뺄까요? 근로자라면 빼면 안 됩니다.`} />
      )}
    </div>
  );
}

async function Balance({ searchParams }: { searchParams: Params }) {
  const isAdmin = (await requireUser()).role === 'admin';
  const params = await searchParams;
  const today = todayInSeoul();
  const { year } = readPeriod(params.y, undefined, today);
  const [from, to] = [`${year}-01-01`, `${year}-12-31`];
  const supabase = await createClient();
  const [employees, holidays, entries, grants, earlyLeave] = await Promise.all([
    readEmployees(supabase, from, to), readHolidays(supabase, from, to), readEntries(supabase, from, to), readGrants(supabase, year), readEarlyLeaveDays(supabase, year),
  ]);
  const off = new Set(holidays.map((h) => h.day));
  const people: Person[] = employees.map((employee) => {
    const mine = entries.filter((e) => e.employee_id === employee.id && !off.has(e.work_date));
    const usage = summarize(mine, off, earlyLeave, today);
    const grant = grants.get(employee.id);
    const prior = priorAccruals(employee, year).length;
    if (!grant || isExempt(employee)) return { employee, grant, usage, mine, expired: 0, prior, needsPrior: false };
    // 월차는 남은 날까지 모두 개근한다고 보고 나눈다. 끝난 월차는 남은 연차에서 뺀다.
    const split = splitLeave(employee, grant, mine, off, earlyLeave, year, today, to);
    const expired = today > split.until ? Math.max(0, split.old.granted - split.old.used - split.old.planned) : 0;
    const asOf = splitLeave(employee, grant, mine, off, earlyLeave, year, today, today < from ? from : today);
    const now = asOf.old.granted + asOf.annual.granted - usage.used - expired;
    return { employee, grant, usage, mine, split, expired, now, prior, needsPrior: prior > 0 && grant.prior_used === null && grant.carried === 0, left: grantTotal(grant) - usage.used - usage.planned - expired };
  });
  const selected = people.find((p) => p.employee.id === params.id);
  const waiting = people.filter((p) => !isExempt(p.employee) && !p.grant).length;
  const step = (y: number) => (y < FIRST_YEAR || y > LAST_YEAR ? undefined : { href: `${PATH}?y=${y}`, label: `${y}년` });

  return (
    <>
      <div className={`mx-auto max-w-6xl ${selected ? 'hidden lg:block' : ''}`}>
        <LeaveHeader active="/balance" year={year} isAdmin={isAdmin}><Stepper label={`${year}년`} prev={step(year - 1)} next={step(year + 1)} /></LeaveHeader>
      </div>
      <SplitView
        backHref={`${PATH}?y=${year}`}
        detail={selected && <Detail person={selected} year={year} isAdmin={isAdmin} earlyLeave={earlyLeave} today={today} />}
        list={
          <>
            {isAdmin && waiting > 0 && (
              <div className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50 p-5 text-sm">
                <p><strong>{waiting}명</strong>의 부여 일수가 확정 전입니다. 이름을 눌러 계산값을 확인하거나 한 번에 확정하세요. 작년에서 넘어온 연차가 있으면 확정한 뒤 각자 화면에서 넣습니다.</p>
                <ConfirmButton action={confirmSuggested} id={String(year)} label="모두 계산값으로 확정" tone="secondary" question={`${waiting}명의 ${year}년 부여 일수를 계산값으로 확정할까요? 나중에 고칠 수 있습니다.`} />
              </div>
            )}
            {people.length === 0 ? <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">{isAdmin ? '등록한 직원이 없습니다.' : '연결된 직원 정보가 없습니다. 관리자에게 요청해 주세요.'}</p> : (
              <ul className={listBox}>
                {people.map(({ employee, grant, usage, left, now, needsPrior }) => (
                  <ListLink key={employee.id} href={`${PATH}?y=${year}&id=${employee.id}`} selected={employee.id === selected?.employee.id}
                    title={employee.name}
                    note={left === undefined || now === undefined ? undefined : `${today < from ? '1월 1일' : '지금'} ${formatDays(Math.max(0, now))} → 연말 ${left < 0 ? `0일, 추가 휴무 ${formatDays(-left)}` : formatDays(left)}`}
                    sub={[left !== undefined && `쓴 연차 ${formatDays(usage.used)}`, left !== undefined && `쓰기로 정함 ${formatDays(usage.planned)}`, `조기퇴근 ${usage.count.조}회`].filter(Boolean).join(' · ')}
                    badge={isExempt(employee) ? '대상 아님' : !grant ? '확정 전' : needsPrior ? '입력 필요' : left! < 0 ? '추가 휴무' : undefined} />
                ))}
              </ul>
            )}
            <p className="text-sm text-stone-500">화살표 왼쪽은 실제로 남아 있는 연차, 오른쪽은 정해 둔 조기퇴근과 휴가까지 모두 쓰면 연말에 남을 연차입니다.</p>
            <p className="text-sm text-stone-500">부여 일수는 회계연도(1월 1일) 기준 계산값입니다. 퇴직할 때는 입사일 기준으로 다시 비교해야 합니다.</p>
          </>
        }
      />
    </>
  );
}

export default function BalancePage(props: { searchParams: Params }) {
  return <Loading><Balance {...props} /></Loading>;
}
