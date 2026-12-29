import { spawn } from 'node:child_process';
import { stat } from 'node:fs/promises';
import { win32 } from 'node:path';

/** 열어도 되는 파일. 프로그램이나 매크로가 든 파일은 열지 않는다. */
const KINDS = ['.xlsx', '.xls', '.csv', '.hwp', '.hwpx', '.docx', '.doc', '.pptx', '.ppt', '.pdf', '.txt', '.jpg', '.jpeg', '.png'];
export const ELSEWHERE = '회사 PC에서 켠 ERP에서만 열립니다.';

/** 탐색기의 '경로 복사'는 따옴표를 붙여 준다. 떼고 모양을 맞춘다. 네트워크 위치(\\서버)와 상위 폴더(..)는 받지 않는다. */
export function pcPath(value: string): string | undefined {
  const path = value.trim().replace(/^"(.*)"$/, '$1').trim().replaceAll('/', '\\').replace(/\\+$/, '').replace(/^[a-z]:/, (d) => d.toUpperCase());
  return /^[A-Z]:\\[^<>:"/|?*\u0000-\u001f\u007f]+$/.test(path) && path.length <= 400 && !path.split('\\').some((s) => s === '.' || s === '..') ? path : undefined;
}
export const isOpenable = (path: string) => KINDS.includes(win32.extname(path).toLowerCase());

/** ERP가 이 PC에서 돌고, 같은 PC의 브라우저로 들어왔을 때만 연다. */
export const isThisPc = (host: string | null, platform: string = process.platform) => platform === 'win32' && /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host ?? '');

/** 열 수 없으면 까닭을 돌려준다. */
export async function whyNot(path: string): Promise<string | undefined> {
  const found = await stat(path).catch(() => undefined);
  if (!found) return `파일을 찾지 못했습니다. 이름이나 위치가 바뀌었는지 확인해 주세요.\n${path}`;
  if (!found.isDirectory() && !isOpenable(path)) return '엑셀, 한글, 워드, PDF, 그림 파일과 폴더만 열 수 있습니다.';
}
/** 탐색기에서 두 번 누른 것과 같다. 그 파일에 정해 둔 프로그램으로 열린다. */
export function openPath(path: string) {
  const child = spawn(win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'explorer.exe'), [`"${path}"`], { detached: true, stdio: 'ignore', windowsVerbatimArguments: true });
  child.on('error', () => {});
  child.unref();
}
