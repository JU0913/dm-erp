// 브라우저 안에서 서류의 글자를 읽는다. 글자로 된 PDF는 그대로 꺼내고, 사진과 스캔은 무료 글자 읽기(Tesseract, 한국어)로 읽는다. 파일도 글자도 밖으로 나가지 않는다.
import type { Opened } from '@/lib/mask/open';
import type { PSM, Worker } from 'tesseract.js';

const PAGES = 2; // 필요한 내용은 앞쪽에 있다
const WIDTH = 1900;
let worker: Promise<Worker> | null = null;
let idle: ReturnType<typeof setTimeout> | undefined;
let queue: Promise<unknown> = Promise.resolve();

/** 표 선이 있는 서류는 AUTO가 칸을 나눠 가장 잘 읽고, 놓친 글자는 SPARSE_TEXT가 흩어진 채로 줍는다. */
const MODES = ['3', '11'] as PSM[];
async function start() {
  const { createWorker, OEM } = await import('tesseract.js');
  return createWorker('kor', OEM.LSTM_ONLY, { workerPath: '/ocr/worker.min.js', corePath: '/ocr', langPath: '/ocr', workerBlobURL: false, cacheMethod: 'none' });
}
export async function readDoc(doc: Opened): Promise<string> {
  if (doc.text.replace(/\s/g, '').length > 20) return doc.text;
  const job = queue.then(async () => {
    clearTimeout(idle);
    worker ??= start();
    try {
      const engine = await worker;
      const pages: string[] = [];
      const sheets = [];
      for (let i = 0; i < Math.min(PAGES, doc.pages); i += 1) sheets.push(await doc.draw(i, WIDTH));
      for (const mode of MODES) {
        await engine.setParameters({ tessedit_pageseg_mode: mode });
        for (const sheet of sheets) pages.push((await engine.recognize(sheet)).data.text);
      }
      return pages.join('\n');
    } catch (error) { worker = null; throw error; }
    // 엔진이 메모리를 많이 쓴다. 1분 동안 안 쓰면 내린다.
    finally { idle = setTimeout(() => { void worker?.then((w) => w.terminate()); worker = null; }, 60_000); }
  });
  queue = job.catch(() => undefined);
  return job;
}
