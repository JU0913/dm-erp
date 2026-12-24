import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PageHead } from '@/components/ui/board';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { SPOTS, type DriveLink, type Spot } from '@/lib/drive-links';
import { createClient } from '@/lib/supabase/server';
import { deleteLink, pasteLinks, saveLink } from './actions';

export const metadata: Metadata = { title: '개인정보 서류(드라이브) | 디엠 ERP' };
type Params = Promise<{ edit?: string }>;
const label = 'block space-y-1.5 text-sm font-medium';

async function Links({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { edit } = await searchParams;
  const { data, error } = await (await createClient()).from('drive_links').select('id, spot, name, url').is('deleted_at', null).order('created_at');
  if (error) throw new Error('드라이브 바로가기를 읽지 못했습니다.');
  const links = data as DriveLink[];
  const target = links.find((l) => l.id === edit);
  return (
    <div>
      <PageHead title="개인정보 서류(드라이브)" sub="누르면 구글드라이브의 파일이 새 창으로 열립니다. 거기서 고치고 인쇄하세요." />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{(Object.keys(SPOTS) as Spot[]).map((spot) => {
          const list = links.filter((l) => l.spot === spot);
          return list.length > 0 && (
            <section key={spot} aria-label={SPOTS[spot]} className={card}><h2 className="mb-2 font-semibold">{SPOTS[spot]}</h2>
              <ul className="space-y-1.5">{list.map((l) => <li key={l.id} className="flex items-center gap-2"><a href={l.url} target="_blank" rel="noreferrer" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-300 px-4 text-sm font-medium hover:bg-orange-50"><ExternalLink aria-hidden className="size-4 shrink-0 text-orange-700" /><span className="min-w-0">{l.name}</span></a><Link href={`/hr/links?edit=${l.id}`} className="shrink-0 px-1 py-2 text-sm text-stone-600 hover:underline">고치기</Link></li>)}</ul></section>
          );
        })}{!links.length && <p className={`${card} text-sm xl:col-span-2`}>아직 연결한 파일이 없습니다. 오른쪽에서 주소를 넣어 주세요.</p>}</div>
        <aside className="space-y-4">
          <section className={`${card} space-y-4`}><h2 className="font-semibold">{target ? '연결 고치기' : '파일 하나 연결하기'}</h2>
            <SaveForm key={target?.id ?? 'new'} action={saveLink} submitLabel="저장" clear={!target}>
              {target && <input type="hidden" name="id" value={target.id} />}
              <label className={label}><span>보이는 곳</span><select name="spot" defaultValue={target?.spot ?? 'contract'} className={input}>{Object.entries(SPOTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className={label}><span>이름</span><input name="name" required maxLength={100} defaultValue={target?.name} placeholder="예: 근로자명부" className={input} /></label>
              <label className={label}><span>구글드라이브 주소</span><input name="url" type="url" required maxLength={500} defaultValue={target?.url} placeholder="https://drive.google.com/…" className={input} /></label>
            </SaveForm>
            {target && <div className="flex items-center justify-between"><Link href="/hr/links" className="text-sm text-stone-600 hover:underline">그만두기</Link><ConfirmButton action={deleteLink} id={target.id} label="연결 지우기" question={`'${target.name}' 연결을 지울까요? 드라이브의 파일은 지워지지 않습니다.`} /></div>}
          </section>
          {!target && <section className={`${card} space-y-4`}><h2 className="font-semibold">여러 개 한꺼번에 붙여 넣기</h2><SaveForm action={pasteLinks} submitLabel="모두 연결" clear><label className={label}><span>한 줄에 하나씩: 보이는 곳 | 이름 | 주소</span><textarea name="lines" required rows={4} placeholder={'직원명부 | 근로자명부 | https://…'} className={`${input} py-2.5 font-normal`} /></label></SaveForm></section>}
          <p className="text-xs text-stone-500">ERP에는 주소만 저장하고 파일 내용은 가져오지 않습니다. 파일은 드라이브에서 공유받은 구글 계정으로 로그인해야 열립니다. 공유 설정이 &lsquo;링크가 있는 모든 사용자&rsquo;로 되어 있지 않은지 확인하세요.</p>
        </aside>
      </div>
    </div>
  );
}
export default function LinksPage(props: { searchParams: Params }) { return <Loading><Links {...props} /></Loading>; }
