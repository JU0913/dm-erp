import { PDFDocument } from 'pdf-lib';
import { expect, it } from 'vitest';
import { bundleBooks } from '@/lib/bankbook-pdf';
import { latestBooks } from '@/lib/corp-papers';

const PNG = new Uint8Array(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64'));
const paper = async (w: number, h: number, pages = 1) => { const d = await PDFDocument.create(); for (let i = 0; i < pages; i++) d.addPage([w, h]).drawText('test'); return { mime: 'application/pdf', bytes: await d.save() }; };
const sizes = async (bytes: Uint8Array) => (await PDFDocument.load(bytes)).getPages().map((p) => [Math.round(p.getWidth()), Math.round(p.getHeight())]);
it('통장사본을 A4 한 파일로 묶고 가로 서류는 종이도 가로로 놓는다', async () => {
  const files = [await paper(842, 595), await paper(595, 842, 2), { mime: 'image/png', bytes: PNG }];
  expect(await sizes(await bundleBooks(files, false))).toEqual([[842, 595], [595, 842], [595, 842], [595, 842]]);
  expect(await sizes(await bundleBooks(files, true))).toEqual([[595, 842], [595, 842]]);
});
it('은행마다 가장 최근 것만 고른다', () => {
  expect(latestBooks([{ bank: '나', n: 1 }, { bank: '가', n: 2 }, { bank: '나', n: 3 }]).map((b) => b.n)).toEqual([2, 1]);
});
