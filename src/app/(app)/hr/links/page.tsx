import { ExternalLink } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { NoAccess } from '@/components/no-access';
import { PcOpen } from '@/components/pc-open';
import { PageHead } from '@/components/ui/board';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { Loading } from '@/components/ui/split-view';
import { card, input } from '@/components/ui/styles';
import { requireUser } from '@/lib/auth';
import { SPOTS, type DriveLink, type Spot } from '@/lib/drive-links';
import { createClient } from '@/lib/supabase/server';
import { deleteLink, pasteLinks, saveLink } from './actions';

export const metadata: Metadata = { title: '개인정보 서류 | 디엠 ERP' };
type Params = Promise<{ edit?: string }>;
const label = 'block space-y-1.5 text-sm font-medium';

async function Links({ searchParams }: { searchParams: Params }) {
  if ((await requireUser()).role !== 'admin') return <NoAccess />;
  const { edit } = await searchParams;
  const { data, error } = await (await createClient()).from('drive_links').select('id, spot, name, url, path').is('deleted_at', null).order('created_at');
  if (error) throw new Error('파일 바로가기를 읽지 못했습니다.');
  const links = data as DriveLink[];
  const target = links.find((l) => l.id === edit);
  return (
    <div>
      <PageHead title="개인정보 서류" sub="누르면 이 PC의 C드라이브에 있는 파일이 엑셀이나 한글로 열립니다." />
      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">{(Object.keys(SPOTS) as Spot[]).map((spot) => {
          const list = links.filter((l) => l.spot === spot);
          return list.length > 0 && (
            <section key={spot} aria-label={SPOTS[spot]} className={card}><h2 className="mb-2 font-semibold">{SPOTS[spot]}</h2>
              <ul className="space-y-1.5">{list.map((l) => <li key={l.id} className="flex items-center gap-2">{l.path ? <PcOpen id={l.id} name={l.name} className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-300 px-4 text-sm font-medium hover:bg-orange-50" /> : <a href={l.url!} target="_blank" rel="noreferrer" className="flex min-h-11 min-w-0 flex-1 items-center gap-2 rounded-xl border border-stone-300 px-4 text-sm font-medium hover:bg-orange-50"><ExternalLink aria-hidden className="size-4 shrink-0 text-orange-700" /><span className="min-w-0">{l.name}<span className="ml-2 text-xs font-normal text-stone-600">드라이브에서 열림</span></span></a>}<Link href={`/hr/links?edit=${l.id}`} className="shrink-0 px-1 py-2 text-sm text-stone-600 hover:underline">고치기</Link></li>)}</ul></section>
          );
        })}{!links.length && <p className={`${card} text-sm xl:col-span-2`}>아직 연결한 파일이 없습니다. 파일 위치를 넣어 주세요.</p>}</div>
        <aside className="space-y-4">
          <section className={`${card} space-y-4`}><h2 className="font-semibold">{target ? '연결 고치기' : '파일 하나 연결하기'}</h2>
            <SaveForm key={target?.id ?? 'new'} action={saveLink} submitLabel="저장" clear={!target}>
              {target && <input type="hidden" name="id" value={target.id} />}
              <label className={label}><span>보이는 곳</span><select name="spot" defaultValue={target?.spot ?? 'contract'} className={input}>{Object.entries(SPOTS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></label>
              <label className={label}><span>이름</span><input name="name" required maxLength={100} defaultValue={target?.name} placeholder="예: 근로자명부" className={input} /></label>
              <label className={label}><span>C드라이브 위치</span><input name="path" maxLength={402} defaultValue={target?.path ?? ''} placeholder={'C:\\폴더\\파일.xlsx'} className={input} /></label>
              <p className="text-xs text-stone-600">파일 탐색기에서 파일이나 폴더를 한 번 누르고, 위쪽 &lsquo;홈&rsquo; 탭의 &lsquo;경로 복사&rsquo;를 누른 뒤 여기에 붙여 넣으세요.</p>
              <label className={label}><span>구글드라이브 주소 (C드라이브에 없을 때만)</span><input name="url" type="url" maxLength={500} defaultValue={target?.url ?? ''} placeholder="https://drive.google.com/…" className={input} /></label>
            </SaveForm>
            {target && <div className="flex items-center justify-between"><Link href="/hr/links" className="text-sm text-stone-600 hover:underline">그만두기</Link><ConfirmButton action={deleteLink} id={target.id} label="연결 지우기" question={`'${target.name}' 연결을 지울까요? 파일은 지워지지 않습니다.`} /></div>}
          </section>
          {!target && <section className={`${card} space-y-4`}><h2 className="font-semibold">여러 개 한꺼번에 붙여 넣기</h2><SaveForm action={pasteLinks} submitLabel="모두 연결" clear><label className={label}><span>한 줄에 하나씩: 보이는 곳 | 이름 | C드라이브 위치</span><textarea name="lines" required rows={4} placeholder={'직원명부 | 근로자명부 | C:\\…'} className={`${input} py-2.5 font-normal`} /></label><p className="text-xs text-stone-600">보이는 곳과 이름이 같은 것이 이미 있으면 위치만 바꿉니다.</p></SaveForm></section>}
          <p className="text-xs text-stone-500">ERP에는 위치만 저장하고 파일 내용은 가져오지 않습니다. 파일은 ERP를 켠 회사 PC에서만 열립니다. 엑셀 파일을 구글드라이브 화면에서 열면 인쇄 범위와 글꼴이 바뀔 수 있으니 여기서 여세요.</p>
        </aside>
      </div>
    </div>
  );
}
export default function LinksPage(props: { searchParams: Params }) { return <Loading><Links {...props} /></Loading>; }
