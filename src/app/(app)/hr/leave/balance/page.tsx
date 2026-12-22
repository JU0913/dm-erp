import type { Metadata } from 'next';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { input } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { formatDay } from '@/lib/dates';
import { todayInSeoul } from '@/lib/effective';
import {
  anniversaryDays, CODE_LABEL, describeGrant, FIRST_YEAR, formatDays, grantTotal, isExempt, LAST_YEAR, readPeriod, splitLeave, suggestGrant, summarize, type Entry, type Grant, type LeaveEmployee, type LeaveSplit, type Usage,
} from '@/lib/leave';
import { readEarlyLeaveDays, readEmployees, readEntries, readGrants, readHolidays } from '@/lib/leave-data';
import { createClient } from '@/lib/supabase/server';
import { confirmSuggested, saveGrant, setExempt } from '../actions';
import { LeaveHeader, Stepper } from '../leave-header';

export const metadata: Metadata = { title: '남은 연차 | 디엠 ERP' };
const PATH = '/hr/leave/balance';
type Params = Promise<{ y?: string; id?: string }>;
type Person = { employee: LeaveEmployee; grant?: Grant; usage: Usage; mine: Entry[]; left?: number; split?: LeaveSplit; expired: number };

const GRANT_FIELDS = [
  ['regular', '정기 연차', '1월 1일에 생기는 일수'],
  ['monthly', '월차', '입사 1년 미만. 매달 개근하면 1일씩, 올해 생기는 개수'],
  ['carried', '이월', '작년에서 넘어온, 아직 쓸 수 있는 일수'],
  ['adjustment', '조정', '더하거나(1) 뺄(-1) 일수. 이유를 메모에 적습니다'],
] as const;

function GrantForm({ employee, grant, year }: { employee: LeaveEmployee; grant?: Grant; year: number }) {
  const suggested = suggestGrant(employee, year);
  const legal = anniversaryDays(employee, year);
  const values: Record<string, number | string> = { carried: 0, adjustment: 0, note: '', ...suggested, ...grant };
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
        {GRANT_FIELDS.map(([key, label, hint]) => (
          <div key={key} className="space-y-1.5 text-sm">
            <label className="block space-y-1.5 font-medium"><span>{label}(일)</span>
              <input name={key} inputMode="decimal" defaultValue={values[key]} aria-describedby={`${key}-hint`} className={input} />
            </label>
            <p id={`${key}-hint`} className="text-stone-500">{hint}</p>
          </div>
        ))}
        <label className="block space-y-1.5 text-sm font-medium"><span>메모</span><input name="note" maxLength={200} defaultValue={values.note} className={input} /></label>
      </SaveForm>
    </section>
  );
}

function Detail({ person: { employee, grant, usage, mine, left, split, expired }, year, isAdmin, earlyLeave }: { person: Person; year: number; isAdmin: boolean; earlyLeave: number }) {
  const exempt = isExempt(employee);
  const days = mine.filter((e) => e.code !== '조').sort((a, b) => a.work_date.localeCompare(b.work_date));
  const facts: [string, string][] = exempt ? [] : [
    ['부여', grant ? `${formatDays(grantTotal(grant))} (${describeGrant(grant)})` : '확정 전'], ['사용', formatDays(usage.used)], ['예정', formatDays(usage.planned)],
    ['남은 연차', left === undefined ? '부여를 확정하면 나옵니다' : formatDays(Math.max(0, left))],
  ];
  if (left !== undefined && left < 0) facts.push(['추가 휴무', `${formatDays(-left)} (연차를 다 쓰고 회사가 더 쉬게 한 날)`]);
  if (split && split.until < `${year}-12-31`) { // 월차와 연차의 끝나는 날이 다른 해
    const rest = (p: LeaveSplit['old']) => formatDays(Math.max(0, p.granted - p.used - p.planned));
    facts.push([expired > 0 ? '끝난 월차' : '월차', expired > 0 ? `${formatDays(expired)} (${formatDay(split.until)}에 끝남. 촉구 절차를 마치지 않았으면 수당 대상)` : `${rest(split.old)} 남음, ${formatDay(split.until)}까지`]);
    facts.push(['연차', `${rest(split.annual)} 남음, ${year}년 12월 31일까지`]);
  }
  facts.push(['조기퇴근', `${usage.count.조}회${earlyLeave && !exempt ? ` (${formatDays(usage.count.조 * earlyLeave)} 차감)` : ' (연차에서 빼지 않음)'}`]);
  return (
    <div className="space-y-6">
      <div>
        <h2 className="mb-1 text-lg font-bold">{employee.name}</h2>
        {exempt && <p className="mb-2 text-sm text-stone-600">연차 대상이 아닙니다. 조기퇴근과 근무 기록만 남깁니다.</p>}
        <dl className="divide-y divide-stone-100 text-sm">
          {facts.map(([label, value]) => (
            <div key={label} className="grid grid-cols-[8rem_1fr] gap-3 py-2.5"><dt className="text-stone-500">{label}</dt>
              <dd className={label === '남은 연차' ? 'font-semibold' : undefined}>{value}</dd></div>
          ))}
        </dl>
      </div>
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
    if (!grant || isExempt(employee)) return { employee, grant, usage, mine, expired: 0 };
    // 월차는 남은 날까지 모두 개근한다고 보고 나눈다. 끝난 월차는 남은 연차에서 뺀다.
    const split = splitLeave(employee, grant, mine, off, earlyLeave, year, today, to);
    const expired = today > split.until ? Math.max(0, split.old.granted - split.old.used - split.old.planned) : 0;
    return { employee, grant, usage, mine, split, expired, left: grantTotal(grant) - usage.used - usage.planned - expired };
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
        detail={selected && <Detail person={selected} year={year} isAdmin={isAdmin} earlyLeave={earlyLeave} />}
        list={
          <>
            {isAdmin && waiting > 0 && (
              <div className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50 p-5 text-sm">
                <p><strong>{waiting}명</strong>의 부여 일수가 확정 전입니다. 이름을 눌러 계산값을 확인하거나 한 번에 확정하세요. 작년에서 넘어온 연차는 확정한 뒤 각자 화면의 이월 칸에 넣습니다.</p>
                <ConfirmButton action={confirmSuggested} id={String(year)} label="모두 계산값으로 확정" tone="secondary" question={`${waiting}명의 ${year}년 부여 일수를 계산값으로 확정할까요? 나중에 고칠 수 있습니다.`} />
              </div>
            )}
            {people.length === 0 ? <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">{isAdmin ? '등록한 직원이 없습니다.' : '연결된 직원 정보가 없습니다. 관리자에게 요청해 주세요.'}</p> : (
              <ul className={listBox}>
                {people.map(({ employee, grant, usage, left }) => (
                  <ListLink key={employee.id} href={`${PATH}?y=${year}&id=${employee.id}`} selected={employee.id === selected?.employee.id}
                    title={left === undefined ? employee.name : `${employee.name} · ${left < 0 ? `추가 휴무 ${formatDays(-left)}` : `${formatDays(left)} 남음`}`}
                    sub={[!isExempt(employee) && grant && `부여 ${formatDays(grantTotal(grant))}`, !isExempt(employee) && `사용 ${formatDays(usage.used)}`, !isExempt(employee) && `예정 ${formatDays(usage.planned)}`, `조기퇴근 ${usage.count.조}회`].filter(Boolean).join(' · ')}
                    badge={isExempt(employee) ? '대상 아님' : !grant ? '확정 전' : left! < 0 ? '추가 휴무' : undefined} />
                ))}
              </ul>
            )}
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
