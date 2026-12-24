// 보내주신 보고서 양식(PDF)에서 부담작업 그림 줄(3쪽)과 REBA 평가표(11쪽)를 떼어 낸다. 브라우저 안에서만 연다.
// 다른 회사가 만든 그림이라 프로그램에 넣어 두지 않고, 사용자가 가진 파일에서 한 번만 가져온다.
const CUTS = [{ slot: 'tasks', page: 3, box: [183.5, 234.6, 1122.2, 303] }, { slot: 'reba', page: 11, box: [194, 158, 974, 772] }] as const;
const PAGE = { w: 1169, h: 827 }; // 자리를 잰 크기

export async function cutForm(file: File): Promise<Record<'tasks' | 'reba', File>> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = '/pdfjs/pdf.worker.min.mjs';
  const task = pdfjs.getDocument({ data: await file.arrayBuffer(), cMapUrl: '/pdfjs/cmaps/', cMapPacked: true, standardFontDataUrl: '/pdfjs/standard_fonts/', wasmUrl: '/pdfjs/wasm/', iccUrl: '/pdfjs/iccs/' });
  const pdf = await task.promise;
  try {
    const made: Partial<Record<'tasks' | 'reba', File>> = {};
    for (const { slot, page: number, box } of CUTS) {
      if (pdf.numPages < number) throw new Error('form');
      const page = await pdf.getPage(number);
      const viewport = page.getViewport({ scale: 230 / 72 });
      if (viewport.width < viewport.height) throw new Error('form');
      const sheet = document.createElement('canvas');
      [sheet.width, sheet.height] = [Math.round(viewport.width), Math.round(viewport.height)];
      await page.render({ canvas: sheet, viewport }).promise;
      const [x1, y1, x2, y2] = [box[0] / PAGE.w * sheet.width, box[1] / PAGE.h * sheet.height, box[2] / PAGE.w * sheet.width, box[3] / PAGE.h * sheet.height];
      const canvas = document.createElement('canvas');
      [canvas.width, canvas.height] = [Math.round(x2 - x1), Math.round(y2 - y1)];
      canvas.getContext('2d')!.drawImage(sheet, x1, y1, x2 - x1, y2 - y1, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.92));
      if (!blob) throw new Error('form');
      made[slot] = new File([blob], `${slot}.jpg`, { type: 'image/jpeg' });
    }
    return made as Record<'tasks' | 'reba', File>;
  } finally { await task.destroy(); }
}

const MAX_SIDE = 1900;
/** 사진을 인쇄에 충분한 크기로 줄인다. 내용은 바꾸지 않고, 휴대폰이 넣은 촬영 위치 정보는 이때 빠진다. */
export async function readyPhoto(file: File): Promise<{ file: File; w: number; h: number }> {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const ratio = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Math.round(image.width * ratio), Math.round(image.height * ratio)];
  const context = canvas.getContext('2d')!;
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.9));
  if (!blob) throw new Error('photo');
  return { file: new File([blob], `${file.name.replace(/\.[^.]*$/, '') || '사진'}.jpg`, { type: 'image/jpeg' }), w: canvas.width, h: canvas.height };
}
