import type { Metadata } from 'next';
import Link from 'next/link';
import { Details, EffectiveDateField, Fields } from '@/components/ui/fields';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Rules } from '@/components/ui/rules';
import { listBox, ListLink, Loading, SplitView, type SearchParams } from '@/components/ui/split-view';
import { card, primaryButton } from '@/components/ui/styles';
import { PAGE_RULES } from '@/config/rules';
import { requireUser } from '@/lib/auth';
import { COMPANY_FIELDS, type CompanyProfile } from '@/lib/company';
import { pickEffective, todayInSeoul, versionState } from '@/lib/effective';
import { createClient } from '@/lib/supabase/server';
import { addCompanyProfile, cancelCompanyProfile } from './actions';

export const metadata: Metadata = { title: '법인정보 | 디엠 ERP' };
const PATH = '/corp/profile';

async function Profile({ searchParams }: { searchParams: SearchParams }) {
  const user = await requireUser();
  const params = await searchParams;
  const supabase = await createClient();
  const { data, error } = await supabase.from('company_profiles').select('*').is('deleted_at', null).order('effective_from', { ascending: false });
  if (error) throw new Error('법인정보를 읽지 못했습니다.');
  const rows: CompanyProfile[] = data;
  const today = todayInSeoul();
  const current = pickEffective(rows, today);
  const canEdit = user.role === 'admin';
  const creating = canEdit && params.new !== undefined;
  const selected = rows.find((r) => r.id === params.id);
  const missing = current ? COMPANY_FIELDS.filter((f) => f.essential && !current[f.key as keyof CompanyProfile]) : [];

  const detail = creating ? (
    <>
      <h2 className="mb-1 text-lg font-bold">법인정보 변경 등록</h2>
      <p className="mb-4 text-sm text-stone-600">현재 내용이 채워져 있습니다. 바뀐 항목만 고치세요.</p>
      <SaveForm action={addCompanyProfile} submitLabel="등록">
        <EffectiveDateField hint="이 날짜부터 발행하는 문서에 적용됩니다. 빈칸을 채우는 것이라면 실제로 유효했던 날짜를 고르세요." />
        <Fields fields={COMPANY_FIELDS} values={current} />
      </SaveForm>
    </>
  ) : selected && (
    <>
      <h2 className="mb-3 text-lg font-bold">{selected.effective_from}부터</h2>
      <Details fields={COMPANY_FIELDS} values={selected} />
      {canEdit && rows.length > 1 && (
        <div className="mt-5">
          <ConfirmButton action={cancelCompanyProfile} id={selected.id} label="이 기록 취소" question={`${selected.effective_from} 시행 기록을 취소할까요? 이 날짜 이후에는 바로 앞 기록이 적용됩니다.`} />
        </div>
      )}
    </>
  );

  return (
    <SplitView
      title="법인정보"
      description="문서에 들어가는 회사 정보입니다. 발행일에 유효한 내용이 자동으로 들어갑니다."
      actions={canEdit && <Link href={`${PATH}?new`} className={primaryButton}>변경 등록</Link>}
      backHref={PATH}
      detail={detail}
      list={
        <>
          <Rules rules={PAGE_RULES.corp} />
          <section className={card}>
            <h2 className="mb-2 font-semibold">현재 유효한 정보</h2>
            {missing.length > 0 && (
              <p className="mb-2 rounded-xl bg-orange-50 p-3 text-sm text-orange-900">증명서와 공문을 발행하려면 {missing.map((f) => f.label).join(', ')} 입력이 필요합니다.</p>
            )}
            {current ? <Details fields={COMPANY_FIELDS} values={current} /> : <p className="text-sm text-stone-500">등록된 정보가 없습니다.</p>}
          </section>
          <section>
            <h2 className="mb-3 font-semibold">시행일별 이력</h2>
            <ul className={listBox}>
              {rows.map((r) => (
                <ListLink key={r.id} href={`${PATH}?id=${r.id}`} selected={!creating && r.id === selected?.id} title={r.legal_name} sub={`${r.effective_from}부터`} badge={versionState(r, rows, today)} />
              ))}
            </ul>
          </section>
        </>
      }
    />
  );
}

export default function ProfilePage(props: { searchParams: SearchParams }) {
  return <Loading><Profile {...props} /></Loading>;
}
