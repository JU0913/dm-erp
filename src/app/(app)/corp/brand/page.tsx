import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { EffectiveDateField } from '@/components/ui/fields';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { listBox, ListLink, Loading, SplitView, type SearchParams } from '@/components/ui/split-view';
import { card, primaryButton } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import type { BrandAsset } from '@/lib/company';
import { pickEffective, todayInSeoul, versionState } from '@/lib/effective';
import { browserUrl } from '@/lib/supabase/env';
import { createClient } from '@/lib/supabase/server';
import { addBrand, cancelBrand } from './actions';

export const metadata: Metadata = { title: '로고·브랜드 | 디엠 ERP' };
const PATH = '/corp/brand';

function Preview({ label, url }: { label: string; url?: string }) {
  return (
    <div>
      <p className="mb-1.5 text-sm text-stone-500">{label}</p>
      {url
        // 만료되는 서명 주소라 next/image로 최적화하지 않는다.
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={url} alt={label} className="h-28 w-full rounded-xl border border-stone-200 bg-white object-contain p-3" />
        : <p className="grid h-28 place-items-center rounded-xl border border-dashed border-stone-300 text-sm text-stone-500">등록 전</p>}
    </div>
  );
}

function BrandView({ row, urls }: { row: BrandAsset; urls: Map<string, string> }) {
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Preview label="로고" url={urls.get(row.logo_file_id ?? '')} />
        <Preview label="직인" url={urls.get(row.seal_file_id ?? '')} />
      </div>
      <p className="flex items-center gap-2 text-sm">
        <span className="text-stone-500">대표 색</span>
        <span className="size-6 rounded-lg border border-stone-200" style={{ background: row.primary_color }} />
        {row.primary_color}
      </p>
    </div>
  );
}

const fileInput = 'block w-full text-sm file:mr-3 file:min-h-11 file:rounded-xl file:border-0 file:bg-stone-100 file:px-4 file:font-medium';

async function Brand({ searchParams }: { searchParams: SearchParams }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const params = await searchParams;
  const supabase = await createClient();
  const [assets, files] = await Promise.all([
    supabase.from('brand_assets').select('*').is('deleted_at', null).order('effective_from', { ascending: false }),
    supabase.from('files').select('id, storage_path').eq('storage_bucket', 'brand'),
  ]);
  if (assets.error || files.error) throw new Error('브랜드 정보를 읽지 못했습니다.');
  const rows: BrandAsset[] = assets.data;
  const today = todayInSeoul();
  const current = pickEffective(rows, today);
  const creating = params.new !== undefined;
  const selected = rows.find((r) => r.id === params.id);

  const shown = [current, selected].flatMap((r) => [r?.logo_file_id, r?.seal_file_id]);
  const wanted = files.data.filter((f) => shown.includes(f.id));
  const signed = wanted.length ? await supabase.storage.from('brand').createSignedUrls(wanted.map((f) => f.storage_path), 600) : { data: [] };
  const urls = new Map(wanted.map((f) => [f.id as string, browserUrl(signed.data?.find((s) => s.path === f.storage_path)?.signedUrl ?? '')]));

  const detail = creating ? (
    <>
      <h2 className="mb-1 text-lg font-bold">로고·브랜드 변경 등록</h2>
      <p className="mb-4 text-sm text-stone-600">파일을 고르지 않은 항목은 지금 것을 그대로 씁니다.</p>
      <SaveForm action={addBrand} submitLabel="등록">
        <EffectiveDateField hint="이 날짜부터 발행하는 문서에 적용됩니다." />
        {(['logo', 'seal'] as const).map((kind) => (
          <div key={kind}>
            <input type="hidden" name={`${kind}_file_id`} value={current?.[`${kind}_file_id`] ?? ''} />
            <label className="block space-y-1.5 text-sm font-medium">
              <span>{kind === 'logo' ? '로고' : '직인'} 이미지</span>
              <input name={kind} type="file" accept="image/png,image/jpeg,image/webp" className={fileInput} />
            </label>
          </div>
        ))}
        <p className="text-sm text-stone-500">PNG, JPG, WebP · 2MB까지. 직인은 배경이 투명한 PNG가 좋습니다.</p>
        <label className="block space-y-1.5 text-sm font-medium"><span>대표 색</span>
          <input name="primary_color" type="color" defaultValue={current?.primary_color ?? '#f97316'} className="block h-11 w-20 rounded-xl border border-stone-300 bg-white p-1" />
        </label>
      </SaveForm>
    </>
  ) : selected && (
    <>
      <h2 className="mb-3 text-lg font-bold">{selected.effective_from}부터</h2>
      <BrandView row={selected} urls={urls} />
      {rows.length > 1 && (
        <div className="mt-5"><ConfirmButton action={cancelBrand} id={selected.id} label="이 기록 취소" question={`${selected.effective_from} 시행 기록을 취소할까요?`} /></div>
      )}
    </>
  );

  return (
    <SplitView
      title="로고·브랜드"
      description="문서에 찍히는 로고와 직인입니다. 직인 이미지는 관리자만 볼 수 있습니다."
      actions={<Link href={`${PATH}?new`} className={primaryButton}>변경 등록</Link>}
      backHref={PATH}
      detail={detail}
      list={
        <>
          <section className={card}>
            <h2 className="mb-4 font-semibold">현재 사용 중</h2>
            {current ? <BrandView row={current} urls={urls} /> : <p className="text-sm text-stone-500">등록된 정보가 없습니다.</p>}
          </section>
          <section>
            <h2 className="mb-3 font-semibold">시행일별 이력</h2>
            <ul className={listBox}>
              {rows.map((r) => (
                <ListLink key={r.id} href={`${PATH}?id=${r.id}`} selected={!creating && r.id === selected?.id} title={`${r.effective_from}부터`}
                  sub={`로고 ${r.logo_file_id ? '있음' : '없음'} · 직인 ${r.seal_file_id ? '있음' : '없음'}`} badge={versionState(r, rows, today)} />
              ))}
            </ul>
          </section>
        </>
      }
    />
  );
}

export default function BrandPage(props: { searchParams: SearchParams }) {
  return <Loading><Brand {...props} /></Loading>;
}
