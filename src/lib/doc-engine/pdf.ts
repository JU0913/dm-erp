import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium, type Browser } from 'playwright-core';

let font: Promise<string> | undefined;

/** PDF에 넣을 글꼴. 네트워크를 쓰지 않도록 파일을 그대로 문서에 담는다. */
export function pdfFontUrl(): Promise<string> {
  font ??= readFile(path.join(process.cwd(), 'public/fonts/PretendardVariable.woff2')).then((b) => `data:font/woff2;base64,${b.toString('base64')}`);
  return font;
}

/** 윈도우에 기본으로 있는 Edge, 없으면 Chrome, 그다음 Playwright용 Chromium을 쓴다. */
async function launch(): Promise<Browser> {
  const executablePath = process.env.PDF_BROWSER_PATH;
  if (executablePath) return chromium.launch({ executablePath });
  for (const channel of ['msedge', 'chrome', undefined]) {
    try {
      return await chromium.launch({ channel });
    } catch {
      // 다음 브라우저를 시도한다.
    }
  }
  throw new Error('PDF를 만들 브라우저(Edge 또는 Chrome)를 찾지 못했습니다.');
}

export async function htmlToPdf(html: string): Promise<Buffer> {
  const browser = await launch();
  try {
    const context = await browser.newContext({ javaScriptEnabled: false, offline: true });
    const page = await context.newPage();
    await page.setContent(html, { waitUntil: 'load' });
    return await page.pdf({ preferCSSPageSize: true, printBackground: true });
  } finally {
    await browser.close();
  }
}
