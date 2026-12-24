import 'server-only';
import { pickEffective } from '@/lib/effective';
import type { Employee, EmployeePay } from '@/lib/employees';
import { PAPER_COLUMNS, type Paper } from '@/lib/papers';
import type { createClient } from '@/lib/supabase/server';

type Client = Awaited<ReturnType<typeof createClient>>;
const granted = async (supabase: Client, wanted: string) => Boolean((await supabase.rpc('has_grant', { wanted })).data);
async function people(supabase: Client): Promise<Employee[]> {
  const { data, error } = await supabase.from('employees').select('*').is('deleted_at', null).order('hired_on').order('name');
  if (error) throw new Error('직원을 읽지 못했습니다.');
  return data;
}

export type ContractRow = { employee: Employee; contract?: Paper; resign?: Paper };
/** 직원마다 가장 최근 근로계약과 퇴사 기록. 지정받지 않았으면 null. */
export async function readContracts(supabase: Client): Promise<ContractRow[] | null> {
  if (!(await granted(supabase, 'labor_contract'))) return null;
  const [employees, papers] = await Promise.all([people(supabase), supabase.from('employee_papers').select(PAPER_COLUMNS).is('deleted_at', null).order('start_on', { ascending: false }).order('created_at', { ascending: false }).limit(1000)]);
  if (papers.error) throw new Error('근로계약 기록을 읽지 못했습니다.');
  const list = papers.data as Paper[];
  return employees.map((employee) => ({ employee, contract: list.find((p) => p.employee_id === employee.id && p.kind === 'contract'), resign: list.find((p) => p.employee_id === employee.id && p.kind === 'resign') }));
}
/** 대표는 근로계약 대상이 아니라 따로 표시한다. */
export function contractState({ employee, contract }: ContractRow, today: string): string {
  if (!contract) return employee.position.startsWith('대표') ? '대상 아님' : '계약서 없음';
  if (contract.end_on && contract.end_on < today && !employee.left_on) return '기한 지남';
  if (!contract.signed_on) return '서명 전';
  return contract.delivered_on ? '완료' : '교부 전';
}

export type PayRow = { employee: Employee; pay?: EmployeePay; hasAccount: boolean; severance: string };
export async function readPayList(supabase: Client, today: string): Promise<PayRow[] | null> {
  if (!(await granted(supabase, 'payroll'))) return null;
  const [employees, pays, accounts] = await Promise.all([people(supabase), supabase.from('employee_pay').select('*').is('deleted_at', null).limit(1000), supabase.from('employee_payroll').select('id, account_no, severance_status')]);
  if (pays.error || accounts.error) throw new Error('급여 정보를 읽지 못했습니다.');
  return employees.map((employee) => {
    const account = accounts.data.find((a) => a.id === employee.id);
    return { employee, pay: pickEffective((pays.data as (EmployeePay & { employee_id: string })[]).filter((p) => p.employee_id === employee.id), today), hasAccount: Boolean(account?.account_no), severance: account?.severance_status ?? '정산 전' };
  });
}
