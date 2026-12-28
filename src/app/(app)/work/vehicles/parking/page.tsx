import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PageHead } from '@/components/ui/board';
import { SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input, secondaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { isMonth } from '@/lib/calendar';
import { addMonths } from '@/lib/dates';
import { pickEffective, todayInSeoul } from '@/lib/effective';
import { COLUMNS, defaultMonth, monthText, PARKING_PATH, PASTE_ORDER, sortVehicles, toVehicle, type Column, type Input } from '@/lib/parking';
import { readFormId, readRequests, readUnitRows } from '@/lib/parking-data';
import { createClient } from '@/lib/supabase/server';
import { readWork } from '@/lib/work-data';
import { pasteVehicles } from './actions';
import { ParkingEditor, UploadButton, VehicleForm } from './editor';

export const metadata: Metadata = { title: '주차증 신청서 | 디엠 ERP' };
type Params = Promise<{ m?: string }>;

async function Parking({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { m } = await searchParams;
  const supabase = await createClient();
  const today = todayInSeoul();
  const month = isMonth(m) ? m : defaultMonth(today);
  const [records, formId, requests, units, companies] = await Promise.all([readWork(supabase, 'vehicles'), readFormId(supabase), readRequests(supabase), readUnitRows(supabase),
    supabase.from('company_profiles').select('trade_name, legal_name, ceo_name, phone, email, effective_from').is('deleted_at', null)]);
  const saved = requests.find((r) => r.month === month);
  const before = requests.find((r) => r.month < month);
  const from = saved ?? before;
  // 사용을 끝낸 차는 새로 고를 수 없지만, 그 차로 저장한 달에는 그대로 보인다.
  const vehicles = sortVehicles(records.filter((r) => r.status !== '종료' || saved?.request.vehicles.some((v) => v.id === r.id))).map(toVehicle);
  const company = pickEffective(companies.data ?? [], today);
  const name = company?.trade_name || company?.legal_name || '';
  const initial: Input = {
    kind: from?.request.kind ?? 'none', columns: from?.request.columns ?? (Object.keys(COLUMNS) as Column[]), firstOnly: from?.request.firstOnly ?? false, date: saved ? saved.request.date : today,
    email: from?.request.email ?? company?.email ?? '', shop: from?.request.shop ?? name, phone: from?.request.phone ?? company?.phone ?? '', mobile: from?.request.mobile ?? '', belong: from?.request.belong ?? name, applicant: from?.request.applicant ?? company?.ceo_name ?? '',
    ids: (from?.request.vehicles ?? []).map((v) => v.id).filter((id) => vehicles.some((v) => v.id === id)),
  };
  const move = (n: number) => `${PARKING_PATH}?m=${addMonths(`${month}-01`, n).slice(0, 7)}`;
  return (
    <div className="space-y-4">
      <PageHead title="주차증 신청서" sub="차량을 체크하면 건물 양식의 칸에 그대로 찍힙니다." actions={
        <nav aria-label="신청할 달" className="flex items-center gap-2"><Link href={move(-1)} aria-label="지난달" className={secondaryButton}>←</Link><strong className="min-w-28 text-center">{monthText(month)}</strong><Link href={move(1)} aria-label="다음 달" className={secondaryButton}>→</Link></nav>} />
      <p className="text-sm text-stone-600">{saved ? '저장한 신청서입니다. 바꾸고 다시 저장할 수 있습니다.' : before ? `${monthText(before.month)}에 신청한 차량을 그대로 골라 두었습니다. 달라진 차만 바꾸세요.` : '처음에는 차량을 넣고 골라 주세요. 다음 달부터는 고른 것이 이어집니다.'}</p>
      {formId ? <ParkingEditor key={`${month}-${formId}`} month={month} initial={initial} vehicles={vehicles} before={before && { month: before.month, vehicles: before.request.vehicles }} formId={formId} units={units} savedUnits={month < today.slice(0, 7) ? saved?.request.units : undefined} total={records.filter((r) => r.status !== '종료').length} />
        : <section aria-label="빈 양식" className={`${card} space-y-3`}><h2 className="font-semibold">먼저 빈 양식을 한 번 올려 주세요</h2><p className="text-sm text-stone-600">글자를 적지 않은 빈 양식 그림(PNG, JPG)을 고르면 바로 올라갑니다.</p><UploadButton text="빈 양식 고르기" /></section>}
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <section aria-label="차량 추가" className={`${card} space-y-3`}><h2 className="font-semibold">차량 추가</h2><VehicleForm /><p className="text-xs text-stone-500">더 이상 쓰지 않는 차는 <Link href="/work/vehicles" className="text-orange-700 underline">차량 목록</Link>에서 상태를 &lsquo;종료&rsquo;로 바꾸면 여기에 나오지 않습니다.</p></section>
        <section aria-label="여러 대 넣기" className={`${card} space-y-3`}>
          <h2 className="font-semibold">여러 대 한꺼번에 넣기</h2>
          <SaveForm action={pasteVehicles} submitLabel="모두 넣기" clear><label className="block space-y-1.5 text-sm font-medium"><span>한 줄에 한 대씩: {PASTE_ORDER.join(' | ')}</span><textarea name="lines" required rows={4} placeholder={'법인 | 12가3456 | 홍길동 | B100호 | 소나타 |'} className={`${input} py-2.5 font-normal`} /></label><label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" name="fix" defaultChecked className="size-4 accent-orange-600" />이미 있는 차는 이 내용으로 고치기 (비워 둔 칸은 그대로)</label></SaveForm>
          {formId && <details><summary className="min-h-9 cursor-pointer font-semibold">건물에서 양식이 바뀌었을 때</summary><p className="mb-3 text-sm text-stone-600">칸의 자리가 지금과 같은 양식만 맞습니다. 모양이 달라졌으면 글자 자리를 다시 맞춰야 합니다.</p><UploadButton text="새 양식 고르기" /></details>}
        </section>
      </div>
    </div>
  );
}

export default function ParkingPage(props: { searchParams: Params }) { return <Loading><Parking {...props} /></Loading>; }
