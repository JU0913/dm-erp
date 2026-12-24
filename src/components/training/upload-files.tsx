'use client';

import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { finishUpload, startUpload } from '@/app/(app)/training/file-actions';
import { primaryButton, secondaryButton } from '@/components/ui/styles';
import { ACCEPT, checkFile, sizeText } from '@/lib/training-files';

const MAX_SIDE = 2000;
/** 휴대폰 사진은 커서 인쇄와 백업이 느려진다. 인쇄에 충분한 크기로 줄인다. */
async function shrink(file: File): Promise<File> {
  try {
    const image = await createImageBitmap(file);
    const ratio = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
    if (ratio === 1 && file.size < 1_500_000) return file;
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [Math.round(image.width * ratio), Math.round(image.height * ratio)];
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#fff';
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close();
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.85));
    return blob ? new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' }) : file;
  } catch { return file; }
}
/** 저장소로 바로 올린다. 진행률을 알려고 fetch 대신 XHR을 쓴다. */
const send = (url: string, file: File, mime: string, onProgress: (percent: number) => void) => new Promise<boolean>((done) => {
  const request = new XMLHttpRequest();
  request.open('PUT', url);
  request.setRequestHeader('content-type', mime);
  request.upload.onprogress = (e) => onProgress(Math.round((e.loaded / e.total) * 100));
  request.onload = () => done(request.status < 300);
  request.onerror = () => done(false);
  request.send(file);
});

/** 사진이나 교육자료를 여러 개 한꺼번에 올린다. id는 사진이면 교육 기록, 자료면 교육 종류다. */
export function UploadFiles({ kind, id, label, primary = false }: { kind: '사진' | '교육자료'; id: string; label: string; primary?: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const upload = async (files: File[]) => {
    setErrors([]);
    setCount(0);
    const failed: string[] = [];
    let done = 0;
    for (const [i, original] of files.entries()) {
      const at = files.length > 1 ? `${i + 1}/${files.length} ` : '';
      const problem = checkFile(kind, original.name, original.size);
      if (problem) { failed.push(`${original.name}: ${problem}`); continue; }
      setBusy(`${at}올리는 중…`);
      try {
        const file = kind === '사진' ? await shrink(original) : original;
        const ticket = await startUpload(kind, id, file.name, file.size);
        if (!ticket.ok) { failed.push(`${original.name}: ${ticket.message}`); continue; }
        if (!(await send(ticket.url, file, ticket.mime, (p) => setBusy(`${at}올리는 중 ${p}%`)))) { failed.push(`${original.name}: 올리지 못했습니다. 다시 시도해 주세요.`); continue; }
        const result = await finishUpload(kind, id, file.name, ticket.path);
        if (result?.ok) done += 1; else failed.push(`${original.name}: ${result?.message}`);
      } catch { failed.push(`${original.name}: 올리지 못했습니다. ${sizeText(original.size)} 파일입니다. 다시 시도해 주세요.`); }
    }
    setBusy('');
    setCount(done);
    setErrors(failed);
    if (input.current) input.current.value = '';
    router.refresh();
  };
  return (
    <div>
      <label className={`${primary ? primaryButton : secondaryButton} cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-orange-700 ${busy ? 'pointer-events-none opacity-60' : ''}`}>
        {busy || label}
        <input ref={input} type="file" multiple disabled={Boolean(busy)} accept={ACCEPT[kind === '사진' ? 'photo' : 'material']} className="sr-only" onChange={(e) => void upload([...(e.target.files ?? [])])} />
      </label>
      {count > 0 && <p role="status" className="mt-1.5 text-sm text-green-700">{count}개를 올렸습니다.</p>}
      {errors.length > 0 && <ul role="alert" className="mt-1.5 space-y-1 text-sm text-red-700">{errors.map((e) => <li key={e}>{e}</li>)}</ul>}
    </div>
  );
}
