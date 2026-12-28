// 고른 통장사본을 A4 PDF 하나로 묶는다.
import { PDFDocument, type PDFPage } from 'pdf-lib';

const A4 = [595.28, 841.89] as const;
const MARGIN = 34; // 12mm
export type BookFile = { mime: string; bytes: Uint8Array };
type Drawable = { width: number; height: number; draw: (page: PDFPage, x: number, y: number, width: number, height: number) => void };

async function drawables(pdf: PDFDocument, file: BookFile): Promise<Drawable[]> {
  if (file.mime === 'application/pdf') {
    const source = await PDFDocument.load(file.bytes, { ignoreEncryption: true });
    return (await pdf.embedPdf(source, source.getPageIndices())).map((p) => ({ width: p.width, height: p.height, draw: (page, x, y, width, height) => page.drawPage(p, { x, y, width, height }) }));
  }
  if (file.mime !== 'image/png' && file.mime !== 'image/jpeg') throw new Error('webp');
  const image = file.mime === 'image/png' ? await pdf.embedPng(file.bytes) : await pdf.embedJpg(file.bytes);
  return [{ width: image.width, height: image.height, draw: (page, x, y, width, height) => page.drawImage(image, { x, y, width, height }) }];
}
/** two면 종이 한 장에 위아래로 둘씩 놓는다. 파일의 비율은 그대로 두고 칸에 맞춘다. */
export async function bundleBooks(files: BookFile[], two: boolean): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const items: Drawable[] = [];
  for (const file of files) items.push(...await drawables(pdf, file));
  const per = two ? 2 : 1;
  for (let i = 0; i < items.length; i += per) {
    // 한 장에 하나씩이면 가로로 긴 서류는 종이도 가로로 놓는다.
    const wide = !two && items[i].width > items[i].height * 1.1;
    const [w, h] = wide ? [A4[1], A4[0]] : A4;
    const page = pdf.addPage([w, h]);
    const slot = (h - MARGIN * (per + 1)) / per;
    items.slice(i, i + per).forEach((d, n) => {
      const scale = Math.min((w - MARGIN * 2) / d.width, slot / d.height);
      const [dw, dh] = [d.width * scale, d.height * scale];
      const top = h - MARGIN - n * (slot + MARGIN);
      d.draw(page, (w - dw) / 2, top - (two ? (slot + dh) / 2 : dh), dw, dh);
    });
  }
  return pdf.save();
}
