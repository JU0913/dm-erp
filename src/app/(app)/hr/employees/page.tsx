import { Circle, CircleCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { DriveLinks } from '@/components/drive-links';
import { Details, EffectiveDateField, Fields } from '@/components/ui/fields';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Rules } from '@/components/ui/rules';
import { Badge, listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { PAGE_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { pickEffective, todayInSeoul, versionState } from '@/lib/effective';
import {
  ACCOUNT_FIELDS, BASIC_FIELDS, PAY_FIELDS, PRIVATE_FIELDS, SEVERANCE_FIELDS, WORK_FIELD, type Employee, type EmployeePay, type EmployeePayroll, type EmployeePrivate,
} from '@/lib/employees';
import { extraFields, PAPER_COLUMNS, paperFields, settleBy, type Paper } from '@/lib/papers';
import { formatDay } from '@/lib/dates';
import { createClient } from '@/lib/supabase/server';
import { contractState, readContracts } from '@/lib/hr-data';
import { INSURANCE_SITE } from '@/config/sites';
import { readLeaving } from '@/lib/task-data';
import { closeTask, reopenTask } from '@/app/(app)/tasks/actions';
import { readEntries } from '@/lib/leave-data';
import { readOfficeDocs } from '@/lib/office-docs';
import { departmentOf, readStaffOrder } from '@/lib/staff';
import { OrderForm } from './order-form';
import { Counts, Departments, Ranks, StaffNotes } from './staff-view';
import { addPay, cancelPay, deleteEmployee, deletePaper, importEmployees, saveEmployee, savePaper, savePayroll } from './actions';

export const metadata: Metadata = { title: '직원명부·인사정보 | 디엠 ERP' };
const PATH = '/hr/employees';
type Params = Promise<{ id?: string; q?: string; left?: string; mode?: string; tab?: string; paper?: string; view?: string; d?: string }>;
const TABS = [['', '기본정보'], ['papers', '입퇴사'], ['pay', '급여'], ['severance', '퇴직금']] as const;
type Area = 'payroll' | 'labor_contract';
const hasGrant = async (area: Area) => Boolean((await (await createClient()).rpc('has_grant', { wanted: area })).data);
const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;

async function EmployeeForm({ employee }: { employee?: Employee }) {
  const supabase = await createClient();
  const [contract, payroll] = employee ? [false, false] : await Promise.all([hasGrant('labor_contract'), hasGrant('payroll')]);
  const extra = [...(contract ? [['contract', '근로계약서', '계약 시작일은 입사일로 들어갑니다.'] as const] : []), ...(payroll ? [['pay', '급여', '입사일부터 적용합니다.'] as const, ['account', '급여 계좌', '예금주가 본인이면 이름을 적으세요.'] as const] : [])];
  const [secret, target, users, sites] = await Promise.all([
    employee ? supabase.from('employee_private').select('birth, address, phone, note').eq('id', employee.id).maybeSingle() : { data: null },
    employee ? supabase.from('training_targets').select('work_kind').eq('id', employee.id).maybeSingle() : { data: null },
    supabase.from('profiles').select('id, email, display_name').is('deleted_at', null).order('email'),
    supabase.from('sites').select('id, name, status').is('deleted_at', null).order('sort'),
  ]);
  const site = employee ? employee.site_id : sites.data?.find((s) => s.status === '운영')?.id;
  return (
    <>
      <h2 className="mb-4 text-lg font-bold">{employee ? `${employee.name} 수정` : '직원 추가'}</h2>
      <SaveForm action={saveEmployee} submitLabel="저장">
        {employee && <input type="hidden" name="id" value={employee.id} />}
        <Fields fields={BASIC_FIELDS} values={{ ...employee }} />
        <Fields fields={[{ ...WORK_FIELD, required: Boolean(target.data) }]} values={{ ...target.data }} />
        <p className="text-sm text-stone-500">근무 구분은 교육 대상·기준에 자동으로 들어갑니다. 안전보건교육 시간이 현장직과 사무직이 다릅니다.</p>
        <label className="block space-y-1.5 text-sm font-medium"><span>근무 사업장</span>
          <select name="site_id" defaultValue={site ?? ''} className={input}>
            <option value="">정하지 않음</option>{sites.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <Fields fields={PRIVATE_FIELDS} values={{ ...secret.data }} />
        <label className="block space-y-1.5 text-sm font-medium"><span>로그인 계정 연결</span>
          <select name="user_id" defaultValue={employee?.user_id ?? ''} className={input}>
            <option value="">연결 안 함</option>{users.data?.map((u) => <option key={u.id} value={u.id}>{u.display_name || u.email}</option>)}
          </select>
        </label>
        {extra.map(([part, title, hint]) => (
          <details key={part} className="rounded-xl border border-stone-200 px-4">
            <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{title}도 함께 등록</summary>
            <div className="space-y-4 pb-4"><p className="text-sm text-stone-500">{hint} 비워 두면 나중에 적을 수 있습니다.</p><Fields fields={extraFields(part)} /></div>
          </details>
        ))}
        {!employee && extra.length < 3 && <p className="text-sm text-stone-500">근로계약서와 급여도 여기서 함께 등록하려면 <Link href="/settings/users" className="font-medium text-orange-700 underline">사용자·권한</Link>에서 볼 수 있게 지정하세요.</p>}
        <p className="text-sm text-stone-500">주민등록번호는 어느 칸에도 적지 마세요. 저장되지 않습니다.</p>
      </SaveForm>
    </>
  );
}

const Locked = ({ what }: { what: string }) => (
  <p className="text-sm text-stone-600">{what} 따로 지정받은 사람만 볼 수 있습니다. <Link href="/settings/users" className="font-medium text-orange-700 underline">사용자·권한</Link>에서 &lsquo;볼 수 있게 하기&rsquo;를 누르세요.</p>
);

const CHECK_TEXT = { insurance: ['신고했으면 체크하기', '신고함', '신고한 날'], join: ['신고했으면 체크하기', '신고함', '신고한 날'], pay: ['모두 줬으면 체크하기', '지급함', '준 날'] } as Record<string, [string, string, string]>;
/** 입사·퇴사 뒤처리를 어디까지 했는지. 남은 것은 할 일에도 나온다. */
async function Leaving({ employee }: { employee: Employee }) {
  const all = (await readLeaving(await createClient(), [employee])).get(employee.id) ?? [];
  const today = todayInSeoul();
  return (['hire', 'leaving'] as const).map((kind) => {
    const steps = all.filter((s) => s.key.startsWith(`${kind}:`));
    if (!steps.length) return null;
    const title = kind === 'hire' ? '입사 처리' : '퇴사 처리';
    const left = steps.filter((s) => !s.done).length;
    return (
      <section key={kind} aria-label={title} className="rounded-xl border border-stone-200">
        <h3 className="flex items-center justify-between gap-2 border-b border-stone-200 px-4 py-3 font-semibold">{title}<Badge tone={left ? '입력 필요' : '완료'}>{left ? `${left}개 남음` : '모두 마침'}</Badge></h3>
        <ul className="divide-y divide-stone-100 text-sm">
          {steps.map((s) => (
            <li key={s.key} className="space-y-3 px-4 py-3">
              <div className="flex items-start gap-3">
                {s.done ? <CircleCheck aria-label="했음" className="mt-0.5 size-5 shrink-0 text-green-700" /> : <Circle aria-label="아직" className="mt-0.5 size-5 shrink-0 text-stone-400" />}
                <div className="min-w-0 flex-1"><strong className="font-medium">{s.label}</strong><p className={s.done ? 'text-stone-600' : s.due < today ? 'font-medium text-red-800' : 'text-stone-600'}>{s.done ?? `${formatDay(s.by)}까지${s.due < today ? ' · 기한 지남' : ''}`}</p></div>
                {s.taskId && <ConfirmButton action={reopenTask} id={s.taskId} label="취소" tone="secondary" question="처리 기록을 취소하고 다시 할 일로 되돌릴까요?" />}
              </div>
              {!s.done && s.clears && <p className="pl-8 text-stone-600">{s.clears} 체크됩니다.{s.step === 'car' && <> <Link href="/work/vehicles" className="font-medium text-orange-700 underline">차량 목록</Link></>}</p>}
              {!s.done && !s.clears && (
                <details className="pl-8"><summary className="min-h-9 cursor-pointer py-1.5 font-medium text-orange-800">{CHECK_TEXT[s.step][0]}</summary>
                  <div className="space-y-3 pt-2"><p className="text-stone-600">{s.guide}</p>
                    {s.step !== 'pay' && <a href={INSURANCE_SITE.href} target="_blank" rel="noreferrer" className={secondaryButton}>{INSURANCE_SITE.label}</a>}
                    <SaveForm action={closeTask} submitLabel={CHECK_TEXT[s.step][1]}>
                      <input type="hidden" name="ref" value={s.key} /><input type="hidden" name="status" value="done" /><input type="hidden" name="stay" value="1" />
                      <label className="block space-y-1.5 font-medium"><span>{CHECK_TEXT[s.step][2]}</span><input name="done_on" type="date" required defaultValue={today} max={today} className={input} /></label>
                    </SaveForm></div></details>
              )}
            </li>
          ))}
        </ul>
      </section>
    );
  });
}

async function Papers({ employee, mode, paper }: { employee: Employee; mode?: string; paper?: string }) {
  if (!(await hasGrant('labor_contract'))) return <div className="space-y-6"><Leaving employee={employee} /><Locked what="근로계약서와 사직서는" /></div>;
  const { data, error } = await (await createClient()).from('employee_papers').select(PAPER_COLUMNS).eq('employee_id', employee.id).is('deleted_at', null).order('start_on', { ascending: false }).order('created_at', { ascending: false });
  if (error) throw new Error('근로계약 기록을 읽지 못했습니다.');
  const papers = data as Paper[];
  const base = `${PATH}?id=${employee.id}&tab=papers`;
  if (mode === 'contract' || mode === 'resign') {
    const old = papers.find((p) => p.id === paper && p.kind === mode);
    return (
      <>
        <h3 className="mb-3 font-semibold">{mode === 'contract' ? '근로계약서' : '퇴사·사직서'} {old ? '수정' : '등록'}</h3>
        <SaveForm key={old?.id ?? mode} action={savePaper} submitLabel="저장">
          <input type="hidden" name="employee_id" value={employee.id} /><input type="hidden" name="kind" value={mode} />
          {old && <input type="hidden" name="id" value={old.id} />}
          <Fields fields={paperFields(mode)} values={old ? { ...old } : mode === 'contract' ? { start_on: papers.some((p) => p.kind === 'contract') ? '' : employee.hired_on } : { end_on: employee.left_on }} />
          <p className="text-sm text-stone-500">{mode === 'resign' ? '저장하면 직원의 퇴직일도 함께 바뀝니다. ' : ''}계약서와 사직서 파일에는 주민등록번호가 있을 수 있어 올리지 않고, 보관 위치만 적습니다.</p>
        </SaveForm>
      </>
    );
  }
  const list = (kind: Paper['kind'], title: string, empty: string) => {
    const items = papers.filter((p) => p.kind === kind);
    return (
      <section>
        <h3 className="mb-1 font-semibold">{title}</h3>
        {items.length === 0 && <p className="text-sm text-stone-500">{empty}</p>}
        <ul className="space-y-4">
          {items.map((p) => (
            <li key={p.id} className="rounded-xl border border-stone-200 px-4 pb-4 pt-1">
              <Details fields={paperFields(kind)} values={{ ...p }} />
              {kind === 'contract' && !p.delivered_on && <p className="mb-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">직원에게 계약서 1부를 준 날이 비어 있습니다.</p>}
              <div className="flex gap-2">
                <Link href={`${base}&mode=${kind}&paper=${p.id}`} className={secondaryButton}>수정</Link>
                <ConfirmButton action={deletePaper} id={p.id} label="삭제" question={kind === 'resign' ? '이 퇴사 기록을 삭제할까요? 직원의 퇴직일은 그대로 남으니 기본정보에서 지우세요.' : '이 근로계약서 기록을 삭제할까요?'} />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-3 flex flex-wrap gap-2">
          {(kind === 'contract' || items.length === 0) && <Link href={`${base}&mode=${kind}`} className={secondaryButton}>{title} 등록</Link>}
          {kind === 'resign' && <a href={`/print/resignation?id=${employee.id}`} target="_blank" className={secondaryButton}>사직서 양식 인쇄</a>}
        </div>
      </section>
    );
  };
  return (
    <div className="space-y-6">
      <p className="text-sm text-stone-700">입사 {formatDay(employee.hired_on)}{employee.left_on && ` · 퇴직 ${formatDay(employee.left_on)}`}</p>
      <Leaving employee={employee} />
      {list('contract', '근로계약서', '적어 둔 근로계약서가 없습니다.')}
      {list('resign', '퇴사·사직서', '퇴사할 때 적습니다.')}
    </div>
  );
}

async function readPayroll(id: string): Promise<EmployeePayroll | null> {
  const { data, error } = await (await createClient()).from('employee_payroll').select('*').eq('id', id).maybeSingle();
  if (error) throw new Error('급여 정보를 읽지 못했습니다.');
  return data;
}

async function Pay({ employee, mode }: { employee: Employee; mode?: string }) {
  if (!(await hasGrant('payroll'))) return <Locked what="급여와 계좌는" />;
  const supabase = await createClient();
  const [payroll, history] = await Promise.all([
    readPayroll(employee.id), supabase.from('employee_pay').select('*').eq('employee_id', employee.id).is('deleted_at', null).order('effective_from', { ascending: false }),
  ]);
  if (history.error) throw new Error('급여 정보를 읽지 못했습니다.');
  const rows: EmployeePay[] = history.data;
  const today = todayInSeoul();
  const total = (p: EmployeePay) => p.base_pay + p.fixed_overtime_pay + p.other_allowance;
  const base = `${PATH}?id=${employee.id}&tab=pay`;
  if (mode === 'pay') {
    return (
      <>
        <h3 className="mb-3 font-semibold">급여 등록</h3>
        <SaveForm action={addPay} submitLabel="등록">
          <input type="hidden" name="id" value={employee.id} />
          <EffectiveDateField label="적용일" hint="이 날짜부터 적용됩니다. 이전 급여는 이력으로 남습니다." />
          <Fields fields={PAY_FIELDS} values={{ ...pickEffective(rows, today), note: '' }} />
        </SaveForm>
      </>
    );
  }
  if (mode === 'account') {
    return (
      <>
        <h3 className="mb-3 font-semibold">급여 계좌</h3>
        <SaveForm action={savePayroll.bind(null, 'account')} submitLabel="저장">
          <input type="hidden" name="id" value={employee.id} />
          <Fields fields={ACCOUNT_FIELDS} values={payroll ?? { account_holder: employee.name }} />
        </SaveForm>
      </>
    );
  }
  return (
    <div className="space-y-6">
      <section>
        <h3 className="mb-2 font-semibold">급여</h3>
        {rows.length === 0 && <p className="text-sm text-stone-500">등록한 급여가 없습니다.</p>}
        <ul className="divide-y divide-stone-100 text-sm">
          {rows.map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 py-3">
              <div>
                <p className="font-medium">월 {won(total(p))}</p>
                <p className="text-stone-600">기본급 {won(p.base_pay)} · 고정연장 {won(p.fixed_overtime_pay)}{p.other_allowance > 0 && ` · 기타 ${won(p.other_allowance)}`}</p>
                <p className="text-stone-500">{p.effective_from}부터{p.note && ` · ${p.note}`}</p>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Badge>{versionState(p, rows, today)}</Badge>
                <ConfirmButton action={cancelPay} id={p.id} label="취소" question={`${p.effective_from}부터 적용한 급여 기록을 취소할까요?`} />
              </div>
            </li>
          ))}
        </ul>
        <Link href={`${base}&mode=pay`} className={`mt-3 ${secondaryButton}`}>급여 등록</Link>
      </section>
      <section>
        <h3 className="mb-1 font-semibold">급여 계좌</h3>
        <Details fields={ACCOUNT_FIELDS} values={{ ...payroll }} />
        <Link href={`${base}&mode=account`} className={`mt-3 ${secondaryButton}`}>계좌 수정</Link>
      </section>
      <Rules rules={PAGE_RULES.payroll} />
    </div>
  );
}

async function Severance({ employee, mode }: { employee: Employee; mode?: string }) {
  if (!(await hasGrant('payroll'))) return <Locked what="퇴직금은" />;
  const payroll = await readPayroll(employee.id);
  if (mode === 'edit') {
    return (
      <>
        <h3 className="mb-3 font-semibold">퇴직금 수정</h3>
        <SaveForm action={savePayroll.bind(null, 'severance')} submitLabel="저장">
          <input type="hidden" name="id" value={employee.id} />
          <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">재직 중이면 <strong>정산 전</strong>, 퇴직해서 퇴직금을 다 줬으면 <strong>정산 완료</strong>를 고릅니다. 재직 중에 중간정산을 했으면 중간정산한 날만 적고 정산 전으로 둡니다.</p>
          <Fields fields={SEVERANCE_FIELDS} values={payroll ?? { severance_status: '정산 전' }} />
        </SaveForm>
      </>
    );
  }
  const waiting = employee.left_on && payroll?.severance_status !== '정산 완료';
  return (
    <div className="space-y-4">
      {waiting && <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">퇴직한 직원입니다. 임금과 퇴직금은 <strong>{formatDay(settleBy(employee.left_on!))}</strong>까지 모두 줘야 합니다.</p>}
      <Details fields={SEVERANCE_FIELDS} values={{ ...payroll }} />
      <p className="text-sm text-stone-600">퇴직금 근속기간은 {formatDay(payroll?.interim_settled_on ?? employee.hired_on)}{payroll?.interim_settled_on ? '에 중간정산한 뒤부터' : '부터'} 셉니다. 금액은 여기서 계산하지 않습니다.</p>
      <Link href={`${PATH}?id=${employee.id}&tab=severance&mode=edit`} className={secondaryButton}>퇴직금 수정</Link>
    </div>
  );
}

async function BasicInfo({ employee }: { employee: Employee }) {
  const supabase = await createClient();
  const [{ data }, { data: target }] = await Promise.all([
    supabase.from('employee_private').select('birth, address, phone, note').eq('id', employee.id).maybeSingle(),
    supabase.from('training_targets').select('work_kind').eq('id', employee.id).maybeSingle(),
  ]);
  const secret: EmployeePrivate | null = data;
  return (
    <>
      <Details fields={[...BASIC_FIELDS.slice(1), WORK_FIELD, ...PRIVATE_FIELDS]} values={{ ...employee, ...target, ...secret }} />
      <div className="mt-4 flex flex-wrap gap-2">
        <Link href={`${PATH}?id=${employee.id}&mode=edit`} className={secondaryButton}>수정</Link>
        <ConfirmButton action={deleteEmployee} id={employee.id} label="명단에서 삭제" question={`${employee.name} 님을 명단에서 삭제할까요? 퇴직한 직원은 삭제하지 말고 입퇴사에서 퇴사를 적으세요.`} />
      </div>
    </>
  );
}

function Detail({ employee, isAdmin, mode, tab, paper }: { employee: Employee; isAdmin: boolean; mode?: string; tab: string; paper?: string }) {
  if (!isAdmin) return <><h2 className="mb-3 text-lg font-bold">{employee.name}</h2><Details fields={BASIC_FIELDS.slice(1)} values={employee} /></>;
  return (
    <>
      <h2 className="mb-2 text-lg font-bold">{employee.name}</h2>
      <nav aria-label="직원 정보" className="mb-4 flex border-b border-stone-200">
        {TABS.map(([key, label]) => (
          <Link key={key} href={`${PATH}?id=${employee.id}${key && `&tab=${key}`}`} scroll={false} aria-current={key === tab ? 'page' : undefined}
            className={`-mb-px inline-flex min-h-11 flex-1 items-center justify-center whitespace-nowrap border-b-2 px-1 text-sm font-medium ${key === tab ? 'border-orange-600 text-orange-700' : 'border-transparent text-stone-600 hover:text-stone-900'}`}>{label}</Link>
        ))}
      </nav>
      {tab === 'papers' ? <Papers employee={employee} mode={mode} paper={paper} /> : tab === 'pay' ? <Pay employee={employee} mode={mode} /> : tab === 'severance' ? <Severance employee={employee} mode={mode} /> : <BasicInfo employee={employee} />}
    </>
  );
}

async function Employees({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  const { id, q = '', left = '', mode, tab: asked, paper, view: wanted, d = '' } = await searchParams;
  const tab = TABS.find(([key]) => key === asked)?.[0] ?? '';
  const isAdmin = user.role === 'admin';
  const supabase = await createClient();
  const { data, error } = await supabase.from('employees').select('*').is('deleted_at', null).order('hired_on').order('name');
  if (error) throw new Error('직원을 읽지 못했습니다.');
  const all: Employee[] = data;
  const today = todayInSeoul();
  const isLeft = (e: Employee) => Boolean(e.left_on && e.left_on < today);
  const shown = all.filter((e) => isLeft(e) === (left === '1') && `${e.name}${e.department}${e.position}${e.duty}`.includes(q.trim()));
  const selected = all.find((e) => e.id === id);
  // 찾거나 퇴직한 직원을 볼 때는 목록으로, 아니면 부서별이나 직급 순으로 보여준다.
  const view = !isAdmin || q || left === '1' ? 'list' : wanted === 'rank' ? 'rank' : 'dept';
  const keep = new URLSearchParams(Object.entries({ q, left, view: view === 'rank' ? 'rank' : '', d }).filter(([, v]) => v));
  const working = all.filter((e) => !isLeft(e));
  const [order, entries, kinds, contracts] = view === 'list' && mode !== 'order' ? [readStaffOrder(null), [], [], null] : await Promise.all([
    readOfficeDocs(supabase, 'staff-order').then((docs) => readStaffOrder(docs[0]?.body)), readEntries(supabase, today, today), supabase.from('training_targets').select('id, work_kind').then(({ data: rows }) => rows ?? []), readContracts(supabase),
  ]);
  const off = new Map(entries.filter((e) => ['연', '반', '공', '조', '퇴', '결'].includes(e.code)).map((e) => [e.employee_id, e.code]));
  const href = (extra: Record<string, string> = {}) => { const p = new URLSearchParams([...keep, ...Object.entries(extra)]); return p.size ? `${PATH}?${p}` : PATH; };

  let detail;
  if (isAdmin && mode === 'order') detail = <div key="order"><h2 className="mb-3 text-lg font-bold">부서·직급 순서</h2><OrderForm {...order} /></div>;
  else if (isAdmin && mode === 'new') detail = <EmployeeForm key="new" />;
  else if (isAdmin && mode === 'import') {
    detail = (
      <>
        <h2 className="mb-2 text-lg font-bold">엑셀로 한 번에 등록</h2>
        <ol className="mb-4 list-decimal space-y-1 pl-5 text-sm text-stone-700">
          <li>양식을 내려받아 두 번째 줄부터 한 줄에 한 명씩 적습니다.</li>
          <li>이름과 입사일은 꼭 적습니다. 나머지는 나중에 채워도 됩니다.</li>
          <li>근무 구분은 현장직, 사무직, 대표 중 하나로 적습니다. 교육 대상·기준에 자동으로 들어갑니다.</li>
          <li>주민등록번호, 급여, 계좌는 적지 않습니다.</li>
        </ol>
        <a href={`${PATH}/template`} className={`mb-5 ${secondaryButton}`}>양식 내려받기</a>
        <SaveForm action={importEmployees} submitLabel="등록">
          <label className="block space-y-1.5 text-sm font-medium"><span>엑셀 파일(.xlsx)</span>
            <input name="file" type="file" accept=".xlsx" required className="block w-full text-sm file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-stone-100 file:px-4 file:font-medium" />
          </label>
        </SaveForm>
      </>
    );
  } else if (selected) {
    detail = isAdmin && mode === 'edit' && !tab ? <EmployeeForm key={selected.id} employee={selected} /> : <Detail key={`${selected.id}-${tab}-${mode}`} employee={selected} isAdmin={isAdmin} mode={mode} tab={tab} paper={paper} />;
  }

  const shared = { order, today, selected: selected?.id, href, off, kinds: new Map(kinds.map((k) => [k.id, k.work_kind])) };
  const missing = contracts && contracts.filter((c) => (!c.employee.left_on || c.employee.left_on >= today) && contractState(c, today) === '계약서 없음').map((c) => ({ id: c.employee.id, name: c.employee.name }));
  const tabs = [['부서별', PATH, view === 'dept'], ['직급 순', `${PATH}?view=rank`, view === 'rank'], ['퇴직한 직원', `${PATH}?left=1`, left === '1']] as const;
  return (
    <SplitView
      title="직원명부·인사정보"
      roomy={view !== 'list'}
      description={isAdmin ? undefined : '본인 정보만 보입니다.'}
      actions={isAdmin && (
        <div className="flex flex-wrap gap-2">
          <nav aria-label="보는 방법" className="inline-flex rounded-xl border border-stone-300 bg-white p-0.5 text-sm">{tabs.map(([name, to, active]) => <Link key={name} href={to} aria-current={active ? 'true' : undefined} className={`inline-flex min-h-9 items-center whitespace-nowrap rounded-lg px-3 ${active ? 'bg-stone-800 font-semibold text-white' : 'text-stone-700 hover:bg-stone-100'}`}>{name}</Link>)}</nav>
          <DriveLinks spot="roster" /><DriveLinks spot="people" manage={false} />
          <Link href={href({ mode: 'order' })} className={secondaryButton}>순서 정하기</Link>
          <Link href={href({ mode: 'import' })} className={secondaryButton}>엑셀로 등록</Link>
          <Link href={href({ mode: 'new' })} className={primaryButton}>직원 추가</Link>
        </div>
      )}
      backHref={href()}
      detail={detail}
      list={
        <>
          {view !== 'list' && <Counts staff={working} order={order} department={d || undefined} href={(extra) => { const p = new URLSearchParams({ ...(view === 'rank' && { view }), ...extra }); return p.size ? `${PATH}?${p}` : PATH; }} />}
          {isAdmin && (
            <form className="grid grid-cols-[1fr_auto_auto] gap-2" key={keep.toString()}>
              <input name="q" defaultValue={q} aria-label="검색" placeholder="이름, 부서 검색" className={input} />
              <select name="left" defaultValue={left} aria-label="재직 여부" className={input}><option value="">재직</option><option value="1">퇴직</option></select>
              <button className={secondaryButton}>찾기</button>
            </form>
          )}
          {view !== 'list' && all.length > 0 ? (<>
            {view === 'rank' ? <Ranks {...shared} staff={working.filter((e) => !d || departmentOf(e, order) === d)} /> : <Departments {...shared} staff={working} department={d || undefined} />}
            {!detail && !d && <StaffNotes {...shared} staff={working} missing={missing} />}
            <Rules rules={PAGE_RULES.employees} />
          </>) : shown.length === 0 ? (
            <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">
              {!isAdmin ? '연결된 직원 정보가 없습니다. 관리자에게 요청해 주세요.' : all.length === 0 ? '등록한 직원이 없습니다. 직원을 추가하거나 엑셀로 등록해 주세요.' : '조건에 맞는 직원이 없습니다.'}
            </p>
          ) : (
            <section>
              <h2 className="mb-3 font-semibold">{left === '1' ? '퇴직' : '재직'} {shown.length}명</h2>
              <ul className={listBox}>
                {shown.map((e) => (
                  <ListLink key={e.id} href={href({ id: e.id })} selected={e.id === selected?.id && !['new', 'import'].includes(mode ?? '')} title={e.name}
                    sub={[e.department, e.position, `${e.hired_on} 입사`, e.left_on && `${e.left_on} 퇴직`].filter(Boolean).join(' · ')} />
                ))}
              </ul>
            </section>
          )}
        </>
      }
    />
  );
}

export default function EmployeesPage(props: { searchParams: Params }) {
  return <Loading><Employees {...props} /></Loading>;
}
