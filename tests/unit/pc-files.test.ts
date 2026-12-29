import { expect, it } from 'vitest';
import { readLines } from '@/lib/drive-links';
import { isOpenable, isThisPc, pcPath } from '@/lib/pc-files';

it('복사한 경로의 따옴표를 떼고, 네트워크나 상위 폴더는 받지 않는다', () => {
  expect(pcPath(' "c:\\1.가상회사\\04_인사\\계약서 (1), 수정.xlsx" ')).toBe('C:\\1.가상회사\\04_인사\\계약서 (1), 수정.xlsx');
  expect(pcPath('C:/가상/폴더/')).toBe('C:\\가상\\폴더');
  for (const bad of ['', 'C:', '\\\\server\\a.xlsx', 'C:\\a\\..\\b.xlsx', 'C:\\a" /x "b', 'https://drive.google.com/x', 'C:\\a\nb', '/etc/passwd']) expect(pcPath(bad), bad).toBeUndefined();
});
it('문서만 열고 프로그램은 열지 않는다', () => {
  for (const ok of ['C:\\a.xlsx', 'C:\\a.HWP', 'C:\\1.b\\a.pdf']) expect(isOpenable(ok), ok).toBe(true);
  for (const no of ['C:\\a.exe', 'C:\\a.xlsm', 'C:\\a.bat', 'C:\\a.lnk', 'C:\\a.xlsx.cmd', 'C:\\a.url', 'C:\\a.html']) expect(isOpenable(no), no).toBe(false);
});
it('ERP를 켠 윈도우 PC의 브라우저에서만 연다', () => {
  expect(isThisPc('localhost:3000', 'win32')).toBe(true);
  for (const [host, platform] of [['localhost:3000', 'linux'], ['192.0.2.1:3000', 'win32'], ['localhost.evil.example', 'win32'], [null, 'win32']] as const) expect(isThisPc(host, platform)).toBe(false);
});
it('붙여 넣은 줄에서 C드라이브 위치를 읽는다', () => {
  expect(readLines('근로계약 | 가상계약서 | C:\\가상\\a.xlsx').links).toEqual([{ spot: 'contract', name: '가상계약서', url: null, path: 'C:\\가상\\a.xlsx' }]);
});
