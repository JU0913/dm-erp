import { CircleCheck, CircleDashed, FileText } from 'lucide-react';
import { addProof, deleteTrainingFile } from '@/app/(app)/training/file-actions';
import { MaskFileInput } from '@/components/ui/mask-file';
import { ConfirmButton, SaveForm } from '@/components/ui/save-form';
import { input } from '@/components/ui/styles';
import { docsOf, PROOF_KINDS } from '@/config/training-docs';
import { opensInline, sizeText, type TrainingFile } from '@/lib/training-files';
import { UploadFiles } from './upload-files';

/** 파일 한 줄. 누르면 새 창에서 열리고, 열 수 없는 형식은 내려받는다. */
export function FileRow({ file, tag }: { file: TrainingFile; tag?: string }) {
  const inline = file.files && opensInline(file.files.mime);
  return (
    <li className="flex items-center gap-2 py-1.5 text-sm">
      <FileText aria-hidden className="size-4 shrink-0 text-stone-400" />
      <a href={`/api/training-files/${file.id}`} target="_blank" className="min-w-0 flex-1 truncate text-orange-700 hover:underline" title={file.name}>{tag && <span className="mr-1.5 text-stone-500">{tag}</span>}{file.name}</a>
      <span className="shrink-0 text-xs text-stone-500">{sizeText(file.files?.size ?? 0)}{!inline && ' · 내려받기'}</span>
      <ConfirmButton action={deleteTrainingFile} id={file.id} label="삭제" question={`'${file.name}' 파일을 삭제할까요?`} />
    </li>
  );
}

/** 한 번의 교육에 붙인 사진과 증빙. */
export function SessionFiles({ sessionId, code, files }: { sessionId: string; code: string; files: TrainingFile[] }) {
  const { proofs } = docsOf(code);
  const photos = files.filter((f) => f.kind === '사진');
  const papers = files.filter((f) => f.kind !== '사진');
  return (
    <section>
      <h3 className="mb-2 font-semibold">사진·증빙</h3>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
        {proofs.map((k) => { const has = files.some((f) => f.kind === k); const Icon = has ? CircleCheck : CircleDashed; return <li key={k} className={`flex items-center gap-1 ${has ? 'text-green-700' : 'text-orange-700'}`}><Icon aria-hidden className="size-4" />{k} {has ? '있음' : '아직 없음'}</li>; })}
      </ul>
      {photos.length > 0 && (
        <ul className="mb-3 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-4">
          {photos.map((p) => (
            <li key={p.id} className="space-y-1">
              {/* 로그인한 사람만 볼 수 있는 주소라 next/image로 다시 만들 수 없다. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <a href={`/api/training-files/${p.id}`} target="_blank"><img src={`/api/training-files/${p.id}`} alt={p.name} loading="lazy" className="aspect-[4/3] w-full rounded-xl border border-stone-200 object-cover" /></a>
              <ConfirmButton action={deleteTrainingFile} id={p.id} label="삭제" question="이 사진을 삭제할까요?" />
            </li>
          ))}
        </ul>
      )}
      <div data-drop className="rounded-xl border border-dashed border-stone-300 p-3"><p className="mb-2 text-sm text-stone-600">교육 사진을 여기로 끌어다 놓으세요. 여러 장도 됩니다.</p><UploadFiles kind="사진" id={sessionId} label="사진 올리기 (여러 장 가능)" primary={proofs.includes('사진') && !photos.length} /></div>
      {papers.length > 0 && <ul className="mt-3 divide-y divide-stone-100">{papers.map((f) => <FileRow key={f.id} file={f} tag={f.kind} />)}</ul>}
      <details className="mt-2 text-sm" open={proofs.some((k) => k !== '사진' && !files.some((f) => f.kind === k)) && !proofs.includes('사진')}>
        <summary className="min-h-10 cursor-pointer py-2 font-medium text-orange-700">서류 올리기 ({PROOF_KINDS.filter((k) => k !== '사진' && k !== '기타').join(', ')})</summary>
        <SaveForm key={papers.length} action={addProof} submitLabel="올리기">
          <input type="hidden" name="id" value={sessionId} />
          <label className="block space-y-1.5 font-medium"><span>무슨 서류인가요</span>
            <select name="kind" defaultValue={proofs.find((k) => k !== '사진' && !files.some((f) => f.kind === k)) ?? '서명본'} className={input}>{PROOF_KINDS.filter((k) => k !== '사진').map((k) => <option key={k}>{k}</option>)}</select>
          </label>
          <MaskFileInput label="PDF나 사진 (20MB까지)" />
        </SaveForm>
      </details>
    </section>
  );
}
