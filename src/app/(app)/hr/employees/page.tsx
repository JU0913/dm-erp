import type { Metadata } from 'next';
import Link from 'next/link';
import { Details, EffectiveDateField, Fields } from '@/components/ui/fields';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Rules } from '@/components/ui/rules';
import { Badge, listBox, ListLink, Loading, SplitView } from '@/components/ui/split-view';
import { input, primaryButton, secondaryButton } from '@/components/ui/styles';
import { PAGE_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { pickEffective, todayInSeoul, versionState } from '@/lib/effective';
import {
  BASIC_FIELDS, PAY_FIELDS, PAYROLL_FIELDS, PRIVATE_FIELDS, WORK_FIELD, type Employee, type EmployeePay, type EmployeePayroll, type EmployeePrivate,
} from '@/lib/employees';
import { createClient } from '@/lib/supabase/server';
import { addPay, cancelPay, deleteEmployee, importEmployees, saveEmployee, savePayroll } from './actions';

export const metadata: Metadata = { title: '직원 | 디엠 ERP' };
const PATH = '/hr/employees';
type Params = Promise<{ id?: string; q?: string; left?: string; mode?: string }>;
const won = (n: number) => `${n.toLocaleString('ko-KR')}원`;

async function EmployeeForm({ employee }: { employee?: Employee }) {
  const supabase = await createClient();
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
        <p className="text-sm text-stone-500">주민등록번호는 어느 칸에도 적지 마세요. 저장되지 않습니다.</p>
      </SaveForm>
    </>
  );
}

async function Payroll({ employee, mode }: { employee: Employee; mode?: string }) {
  const supabase = await createClient();
  const { data: allowed } = await supabase.rpc('has_grant', { wanted: 'payroll' });
  if (!allowed) return <p className="text-sm text-stone-500">급여와 계좌는 따로 지정받은 사람만 볼 수 있습니다.</p>;

  const [info, history] = await Promise.all([
    supabase.from('employee_payroll').select('*').eq('id', employee.id).maybeSingle(),
    supabase.from('employee_pay').select('*').eq('employee_id', employee.id).is('deleted_at', null).order('effective_from', { ascending: false }),
  ]);
  if (info.error || history.error) throw new Error('급여 정보를 읽지 못했습니다.');
  const payroll: EmployeePayroll | null = info.data;
  const rows: EmployeePay[] = history.data;
  const today = todayInSeoul();
  const current = pickEffective(rows, today);
  const total = (p: EmployeePay) => p.base_pay + p.fixed_overtime_pay + p.other_allowance;
  const base = `${PATH}?id=${employee.id}`;

  if (mode === 'pay') {
    return (
      <>
        <h3 className="mb-3 font-semibold">급여 등록</h3>
        <SaveForm action={addPay} submitLabel="등록">
          <input type="hidden" name="id" value={employee.id} />
          <EffectiveDateField label="적용일" hint="이 날짜부터 적용됩니다. 이전 급여는 이력으로 남습니다." />
          <Fields fields={PAY_FIELDS} values={{ ...current, note: '' }} />
        </SaveForm>
      </>
    );
  }
  if (mode === 'payroll') {
    return (
      <>
        <h3 className="mb-3 font-semibold">계좌·퇴직금 정산</h3>
        <SaveForm action={savePayroll} submitLabel="저장">
          <input type="hidden" name="id" value={employee.id} />
          <p className="rounded-xl bg-stone-50 px-4 py-3 text-sm text-stone-700">재직 중이면 <strong>정산 전</strong>, 퇴직해서 퇴직금을 다 줬으면 <strong>정산 완료</strong>를 고릅니다. 재직 중에 중간정산을 했으면 중간정산한 날만 적고 정산 전으로 둡니다.</p>
          <Fields fields={PAYROLL_FIELDS} values={payroll ?? { account_holder: employee.name, severance_status: '해당 없음' }} />
        </SaveForm>
      </>
    );
  }
  return (
    <div className="space-y-6">
      <Rules rules={PAGE_RULES.payroll} />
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
        <h3 className="mb-1 font-semibold">계좌·퇴직금 정산</h3>
        <Details fields={PAYROLL_FIELDS} values={{ ...payroll }} />
        <Link href={`${base}&mode=payroll`} className={`mt-3 ${secondaryButton}`}>수정</Link>
      </section>
    </div>
  );
}

async function Detail({ employee, isAdmin, mode }: { employee: Employee; isAdmin: boolean; mode?: string }) {
  if (!isAdmin) return <><h2 className="mb-3 text-lg font-bold">{employee.name}</h2><Details fields={BASIC_FIELDS.slice(1)} values={employee} /></>;
  if (mode === 'pay' || mode === 'payroll') return <><h2 className="mb-4 text-lg font-bold">{employee.name}</h2><Payroll employee={employee} mode={mode} /></>;
  const supabase = await createClient();
  const [{ data }, { data: target }] = await Promise.all([
    supabase.from('employee_private').select('birth, address, phone, note').eq('id', employee.id).maybeSingle(),
    supabase.from('training_targets').select('work_kind').eq('id', employee.id).maybeSingle(),
  ]);
  const secret: EmployeePrivate | null = data;
  return (
    <div className="space-y-6">
      <div>
        <h2 className="mb-3 text-lg font-bold">{employee.name}</h2>
        <Details fields={[...BASIC_FIELDS.slice(1), WORK_FIELD, ...PRIVATE_FIELDS]} values={{ ...employee, ...target, ...secret }} />
        <div className="mt-4 flex flex-wrap gap-2">
          <Link href={`${PATH}?id=${employee.id}&mode=edit`} className={secondaryButton}>수정</Link>
          <ConfirmButton action={deleteEmployee} id={employee.id} label="명단에서 삭제" question={`${employee.name} 님을 명단에서 삭제할까요? 퇴직한 직원은 삭제하지 말고 퇴직일을 입력하세요.`} />
        </div>
      </div>
      <div className="border-t border-stone-200 pt-5"><Payroll employee={employee} /></div>
    </div>
  );
}

async function Employees({ searchParams }: { searchParams: Params }) {
  const user = await requireUser();
  const { id, q = '', left = '', mode } = await searchParams;
  const isAdmin = user.role === 'admin';
  const supabase = await createClient();
  const { data, error } = await supabase.from('employees').select('*').is('deleted_at', null).order('hired_on').order('name');
  if (error) throw new Error('직원을 읽지 못했습니다.');
  const all: Employee[] = data;
  const today = todayInSeoul();
  const isLeft = (e: Employee) => Boolean(e.left_on && e.left_on < today);
  const shown = all.filter((e) => isLeft(e) === (left === '1') && `${e.name}${e.department}${e.position}${e.duty}`.includes(q.trim()));
  const selected = all.find((e) => e.id === id);
  const keep = new URLSearchParams(Object.entries({ q, left }).filter(([, v]) => v));
  const href = (extra: Record<string, string> = {}) => { const p = new URLSearchParams([...keep, ...Object.entries(extra)]); return p.size ? `${PATH}?${p}` : PATH; };

  let detail;
  if (isAdmin && mode === 'new') detail = <EmployeeForm key="new" />;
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
    detail = isAdmin && mode === 'edit' ? <EmployeeForm key={selected.id} employee={selected} /> : <Detail key={`${selected.id}-${mode}`} employee={selected} isAdmin={isAdmin} mode={mode} />;
  }

  return (
    <SplitView
      title="직원"
      description={isAdmin ? '여기에 등록하면 증명서를 쓸 때 이름만 골라 채울 수 있습니다.' : '본인 정보만 보입니다.'}
      actions={isAdmin && (
        <div className="flex gap-2">
          <Link href={href({ mode: 'import' })} className={secondaryButton}>엑셀로 등록</Link>
          <Link href={href({ mode: 'new' })} className={primaryButton}>직원 추가</Link>
        </div>
      )}
      backHref={href()}
      detail={detail}
      list={
        <>
          {isAdmin && <Rules rules={PAGE_RULES.employees} />}
          {isAdmin && (
            <form className="grid grid-cols-[1fr_auto_auto] gap-2" key={keep.toString()}>
              <input name="q" defaultValue={q} aria-label="검색" placeholder="이름, 부서 검색" className={input} />
              <select name="left" defaultValue={left} aria-label="재직 여부" className={input}><option value="">재직</option><option value="1">퇴직</option></select>
              <button className={secondaryButton}>찾기</button>
            </form>
          )}
          {shown.length === 0 ? (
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
