import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { Details, EffectiveDateField, Fields } from '@/components/ui/fields';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { listBox, ListLink, Loading, SplitView, type SearchParams } from '@/components/ui/split-view';
import { input, primaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { BANK_FIELDS, type BankAccount } from '@/lib/company';
import { todayInSeoul, versionState } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { addBankAccount, cancelBankAccount, endBankAccount } from './actions';

export const metadata: Metadata = { title: '계좌 | 디엠 ERP' };
const PATH = '/corp/bank-accounts';

async function BankAccounts({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  if (user.role === 'staff') return <NoAccess />;
  const params = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.from('bank_accounts').select('*').is('deleted_at', null).order('effective_from', { ascending: false });
  if (error) throw new Error('계좌를 읽지 못했습니다.');
  const rows: BankAccount[] = data;
  const today = todayInSeoul();
  const purposes = [...new Set(rows.map((r) => r.purpose))].sort((a, b) => a.localeCompare(b, 'ko'));
  const canEdit = user.role === 'admin';
  const creating = canEdit && params.new !== undefined;
  const selected = rows.find((r) => r.id === params.id);

  const detail = creating ? (
    <>
      <h2 className="mb-4 text-lg font-bold">계좌 등록</h2>
      <SaveForm action={addBankAccount} submitLabel="등록">
        <EffectiveDateField hint="같은 용도의 계좌는 이 날짜부터 새 계좌로 바뀝니다." />
        <Fields fields={BANK_FIELDS} />
      </SaveForm>
    </>
  ) : selected && (
    <div key={selected.id}>
      <h2 className="mb-3 text-lg font-bold">{selected.purpose}</h2>
      <Details fields={[...BANK_FIELDS, { key: 'effective_from', label: '시행일' }, { key: 'ended_on', label: '사용 종료일' }]} values={selected} />
      {canEdit && (
        <div className="mt-5 space-y-6">
          <SaveForm action={endBankAccount} submitLabel="종료일 저장">
            <input type="hidden" name="id" value={selected.id} />
            <label className="block space-y-1.5 text-sm font-medium"><span>사용 종료일</span>
              <input name="ended_on" type="date" min={selected.effective_from} defaultValue={selected.ended_on ?? ''} className={input} />
              <span className="block font-normal text-stone-500">이 날짜까지 사용합니다. 비우면 계속 사용합니다.</span>
            </label>
          </SaveForm>
          <ConfirmButton action={cancelBankAccount} id={selected.id} label="잘못 등록한 기록 취소" question="이 계좌 기록을 취소할까요?" />
        </div>
      )}
    </div>
  );

  return (
    <SplitView
      title="계좌"
      description="용도별로 오늘 유효한 계좌가 '현재'로 표시됩니다."
      actions={canEdit && <Link href={`${PATH}?new`} className={primaryButton}>계좌 등록</Link>}
      backHref={PATH}
      detail={detail}
      list={
        <>
          {rows.length === 0 && <p className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-600">등록한 계좌가 없습니다.</p>}
          {purposes.map((purpose) => {
            const group = rows.filter((r) => r.purpose === purpose);
            return (
              <section key={purpose}>
                <h2 className="mb-3 font-semibold">{purpose}</h2>
                <ul className={listBox}>
                  {group.map((r) => (
                    <ListLink key={r.id} href={`${PATH}?id=${r.id}`} selected={!creating && r.id === selected?.id} title={`${r.bank_name} ${r.account_no}`}
                      sub={`${r.effective_from}부터${r.ended_on ? ` ${r.ended_on}까지` : ''} · ${r.holder}`} badge={versionState(r, group, today)} />
                  ))}
                </ul>
              </section>
            );
          })}
        </>
      }
    />
  );
}

export default function BankAccountsPage(props: { searchParams: SearchParams }) {
  return <Loading><BankAccounts {...props} /></Loading>;
}
