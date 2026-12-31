// 파일을 브라우저 안에서만 열고, 가린 새 파일을 만든다. 원본은 서버로 보내지 않는다.
import { findResidentNos, type Box, type Piece } from './boxes';

export type Boxes = Record<number, Box[]>;
export type Opened = {
  pages: number;
  /** 글자로 된 PDF라서 주민등록번호를 스스로 찾아볼 수 있었는지. 사진과 스캔은 못 찾는다. */
  readable: boolean;
  /** PDF에 글자로 들어 있는 내용. 사진과 스캔은 빈 글. */
  text: string;
  found: Boxes;
  /** 쪽을 그린다. width는 그릴 너비(픽셀)다. */
  draw: (page: number, width: number) => Promise<HTMLCanvasElement>;
  save: (boxes: Boxes) => Promise<File>;
  close: () => void;
};

const MAX_BYTES = 20 * 1024 * 1024;
/** A4 가로 8.27인치 기준의 선명도. 20MB가 넘으면 한 단계씩 낮춘다. */
const DPI = [180, 140, 110];
const MAX_SIDE = 6000;

function sheet(width: number, height: number) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(width), Math.round(height)];
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, context };
}
/** 네모 자리의 원래 그림을 검은색으로 덮어쓴다. 새 그림에는 그 아래 내용이 남지 않는다. */
function black(canvas: HTMLCanvasElement, boxes: Box[] = []) {
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#000';
  for (const b of boxes) context.fillRect(Math.floor(b.x * canvas.width), Math.floor(b.y * canvas.height), Math.ceil(b.w * canvas.width) + 1, Math.ceil(b.h * canvas.height) + 1);
}
const jpeg = (canvas: HTMLCanvasElement) => new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('jpeg'))), 'image/jpeg', 0.88));
const rename = (name: string, ext: string) => `${name.replace(/\.[^.]*$/, '').replace(/_가림$/, '')}_가림.${ext}`;

export async function openFile(file: File): Promise<Opened> {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name) ? openPdf(file) : openImage(file);
}

async function openImage(file: File): Promise<Opened> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const render = (width: number) => {
    const scale = width / image.width;
    const { canvas, context } = sheet(width, image.height * scale);
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas;
  };
  return {
    pages: 1, readable: false, text: '', found: {},
    draw: async (_page, width) => render(width),
    save: async (boxes) => {
      const canvas = render(image.width * Math.min(1, MAX_SIDE / Math.max(image.width, image.height)));
      black(canvas, boxes[0]);
      return new File([await jpeg(canvas)], rename(file.name, 'jpg'), { type: 'image/jpeg' });
    },
    close: () => image.close(),
  };
}

async function openPdf(file: File): Promise<Opened> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/', iccUrl: '/pdfjs/iccs/' });
  const pdf = await task.promise;
  const render = async (index: number, scaleFor: (width: number, height: number) => number) => {
    const page = await pdf.getPage(index + 1);
    const size = page.getViewport({ scale: 1 });
    const scale = Math.min(scaleFor(size.width, size.height), MAX_SIDE / Math.max(size.width, size.height));
    const viewport = page.getViewport({ scale });
    const { canvas } = sheet(viewport.width, viewport.height);
    // print: 화면에는 안 보이고 인쇄에만 나오는 도장이나 주석까지 그린다.
    await page.render({ canvas, viewport, intent: 'print' }).promise;
    return { canvas, size };
  };

  const found: Boxes = {};
  let letters = 0;
  let text = '';
  for (let i = 0; i < pdf.numPages; i += 1) {
    const page = await pdf.getPage(i + 1);
    const size = page.getViewport({ scale: 1 });
    const pieces = (await page.getTextContent()).items.flatMap((item): Piece[] => {
      if ('str' in item) text += item.str + (item.hasEOL ? '\n' : ' ');
      if (!('str' in item) || !item.str) return [];
      const [, , , , x, y] = pdfjs.Util.transform(size.transform, item.transform) as number[];
      const h = item.height || Math.abs(item.transform[3]) || 10;
      return [{ text: item.str, x, y: y - h, w: item.width, h }];
    });
    letters += pieces.reduce((n, p) => n + p.text.trim().length, 0);
    const boxes = findResidentNos(pieces, size);
    if (boxes.length) found[i] = boxes;
  }

  return {
    pages: pdf.numPages, readable: letters > 0, text, found,
    draw: async (index, width) => (await render(index, (w) => width / w)).canvas,
    // 가린 쪽만 바꾸면 다른 쪽과 함께 쓰는 그림이나 글자에 원래 번호가 남을 수 있다. 그래서 모든 쪽을 그림으로 새로 만든다.
    save: async (boxes) => {
      const { PDFDocument } = await import('pdf-lib');
      let last: Uint8Array<ArrayBuffer> | undefined;
      for (const dpi of DPI) {
        const out = await PDFDocument.create();
        for (let i = 0; i < pdf.numPages; i += 1) {
          const { canvas, size } = await render(i, () => dpi / 72);
          black(canvas, boxes[i]);
          const image = await out.embedJpg(await (await jpeg(canvas)).arrayBuffer());
          out.addPage([size.width, size.height]).drawImage(image, { x: 0, y: 0, width: size.width, height: size.height });
          canvas.width = 0; // 쪽이 많아도 메모리가 쌓이지 않게 바로 비운다
        }
        last = new Uint8Array(await out.save());
        if (last.length <= MAX_BYTES) break;
      }
      return new File([last!], rename(file.name, 'pdf'), { type: 'application/pdf' });
    },
    close: () => void task.destroy(),
  };
}
