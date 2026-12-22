import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { chromium, type Browser } from "playwright-core";

/** PDF 렌더링에서 폰트를 읽어 오는 가상 주소. 외부 네트워크를 쓰지 않는다. */
export const PDF_FONT_BASE = "https://dm-erp.fonts.local";

let browserPromise: Promise<Browser> | null = null;

function getBrowser() {
  if (!browserPromise) {
    browserPromise = chromium
      .launch({
        executablePath: process.env.CHROMIUM_PATH || undefined,
        args: ["--no-sandbox", "--disable-dev-shm-usage", "--font-render-hinting=none"],
      })
      .catch((e) => {
        browserPromise = null;
        throw e;
      });
  }
  return browserPromise;
}

/** A4 PDF 생성. HTML 안의 이미지는 data URL 이어야 한다(외부 요청 차단). */
export async function htmlToPdf(html: string): Promise<Buffer> {
  const browser = await getBrowser();
  const context = await browser.newContext({ javaScriptEnabled: false });
  try {
    const page = await context.newPage();
    await page.route("**/*", async (route) => {
      const url = route.request().url();
      if (url.startsWith(PDF_FONT_BASE + "/fonts/")) {
        const name = path.basename(new URL(url).pathname);
        if (/^Pretendard-[A-Za-z]+\.woff2$/.test(name)) {
          const body = await fs.readFile(path.join(process.cwd(), "public", "fonts", name));
          return route.fulfill({ status: 200, contentType: "font/woff2", body });
        }
      }
      if (url.startsWith("data:")) return route.continue();
      return route.abort();
    });
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    const pdf = await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });
    return Buffer.from(pdf);
  } finally {
    await context.close();
  }
}
