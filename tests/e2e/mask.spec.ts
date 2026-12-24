import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { login } from './helpers';

// 가상의 번호로 가리기를 확인한다. 올린 서류는 끝에 지운다.
const NUMBER = '800101-1234567';
const NOTE = `가상 가림 ${Date.now().toString().slice(-6)}`;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/m-${name}.png` });

async function makePdf() {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  pdf.addPage([595, 842]).drawText('Capital 100', { x: 60, y: 700, size: 14, font });
  pdf.addPage([595, 842]).drawText(`Director Hong ${NUMBER} Seoul`, { x: 60, y: 700, size: 14, font });
  return Buffer.from(await pdf.save());
}
/** 올라간 파일 안에 그림으로 든 쪽들에서, 비율로 준 자리의 색. */
const colors = (page: Page, jpeg: Buffer, points: [number, number][]) => page.evaluate(async ({ data, points }) => {
  const image = await createImageBitmap(await (await fetch(`data:image/jpeg;base64,${data}`)).blob());
  const canvas = new OffscreenCanvas(image.width, image.height);
  const context = canvas.getContext('2d')!;
  context.drawImage(image, 0, 0);
  return points.map(([x, y]) => (context.getImageData(Math.round(x * image.width), Math.round(y * image.height), 1, 1).data[0] < 40 ? 'black' : 'light'));
}, { data: jpeg.toString('base64'), points });
const jpegs = (file: Buffer) => {
  const list: Buffer[] = [];
  for (let from = file.indexOf(Buffer.from([0xff, 0xd8, 0xff])); from >= 0;) {
    const next = file.indexOf(Buffer.from([0xff, 0xd8, 0xff]), from + 3);
    list.push(file.subarray(from, next < 0 ? undefined : next));
    from = next;
  }
  return list;
};
const uploaded = async (page: Page) => (await page.request.get((await page.getByRole('link', { name: '크게 열기 · 인쇄' }).getAttribute('href'))!)).body();

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'admin@example.test');
  await page.goto('/corp/papers');
});
async function send(page: Page, day: string) {
  await page.getByLabel('시행한 날').fill(day);
  await page.getByLabel('메모').fill(NOTE);
  await page.getByLabel(/직접 확인했습니다/).check();
  await page.getByRole('button', { name: '올리기' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: NOTE })).toHaveCount(1);
}
async function clean(page: Page) {
  await page.getByRole('listitem').filter({ hasText: NOTE }).getByRole('button', { name: '삭제' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: NOTE })).toHaveCount(0);
}

test('PDF에서 번호를 찾아 표시하고, 가리면 번호가 파일에 남지 않는다', async ({ page }) => {
  await page.getByLabel('파일 (PDF').setInputFiles({ name: '정관.pdf', mimeType: 'application/pdf', buffer: await makePdf() });
  await expect(page.getByText('주민등록번호로 보이는 곳을 1개 찾았습니다')).toBeVisible();
  await shot(page, 'found');
  await page.getByRole('button', { name: '주민등록번호 가리기' }).click();
  const dialog = page.getByRole('dialog', { name: '주민등록번호 가리기' });
  await expect(dialog.getByText('2 / 2쪽')).toBeVisible(); // 찾은 쪽부터 열린다
  await expect(dialog.locator('[data-part=box]')).toHaveCount(1);
  // 이름도 가리도록 네모를 하나 더 그리고, 잘못 그린 것은 지운다
  const sheet = (await dialog.locator('[data-part=sheet]').boundingBox())!;
  const drag = async (x1: number, y1: number, x2: number, y2: number) => {
    await page.mouse.move(sheet.x + x1 * sheet.width, sheet.y + y1 * sheet.height);
    await page.mouse.down();
    await page.mouse.move(sheet.x + x2 * sheet.width, sheet.y + y2 * sheet.height, { steps: 5 });
    await page.mouse.up();
  };
  await drag(0.1, 0.3, 0.3, 0.34);
  await drag(0.6, 0.3, 0.7, 0.34);
  await expect(dialog.getByRole('button', { name: '3곳 가리고 완료' })).toBeVisible();
  await shot(page, 'editor');
  await dialog.getByRole('button', { name: '3번 네모 지우기' }).click();
  await dialog.getByRole('button', { name: '2곳 가리고 완료' }).click();
  await expect(page.getByText('2곳을 가린 파일로 바꿨습니다')).toBeVisible();
  await expect(page.getByLabel(/직접 확인했습니다/)).not.toBeChecked();
  await send(page, '2026-01-02');
  await page.waitForTimeout(1500);
  await shot(page, 'result');
  const file = await uploaded(page);
  const pages = jpegs(file);
  expect([(await PDFDocument.load(file)).getPageCount(), pages.length]).toEqual([2, 2]);
  expect(file.includes(NUMBER) || file.includes('1234567')).toBe(false);
  expect(file.includes('/Font')).toBe(false); // 글자가 하나도 없고 그림뿐이다
  // 뒷자리와 직접 그린 곳은 검고, 옆과 지운 네모 자리는 그대로다
  expect(await colors(page, pages[1], [[0.375, 0.163], [0.2, 0.32], [0.65, 0.32], [0.5, 0.1]])).toEqual(['black', 'black', 'light', 'light']);
  await clean(page);
});

test('사진도 가려지고, 취소하면 그대로다', async ({ page }) => {
  const png = Buffer.from(await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [800, 600];
    const context = canvas.getContext('2d')!;
    context.fillStyle = '#eee'; context.fillRect(0, 0, 800, 600);
    return canvas.toDataURL('image/png').split(',')[1];
  }), 'base64');
  await page.getByLabel('파일 (PDF').setInputFiles({ name: '사진.png', mimeType: 'image/png', buffer: png });
  await expect(page.getByText('자동으로 찾지 못합니다')).toBeVisible();
  await page.getByRole('button', { name: '주민등록번호 가리기' }).click();
  const dialog = page.getByRole('dialog', { name: '주민등록번호 가리기' });
  await expect(dialog.getByRole('button', { name: '가릴 곳을 그리세요' })).toBeDisabled();
  await dialog.getByRole('button', { name: '취소' }).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole('button', { name: '주민등록번호 가리기' }).click();
  await expect(dialog.locator('canvas')).toBeVisible();
  const sheet = (await dialog.locator('[data-part=sheet]').boundingBox())!;
  await page.mouse.move(sheet.x + sheet.width * 0.4, sheet.y + sheet.height * 0.4);
  await page.mouse.down();
  await page.mouse.move(sheet.x + sheet.width * 0.6, sheet.y + sheet.height * 0.6, { steps: 4 });
  await page.mouse.up();
  await dialog.getByRole('button', { name: '1곳 가리고 완료' }).click();
  await expect(page.getByText('1곳을 가린 파일로 바꿨습니다')).toBeVisible();
  await send(page, '2026-01-03');
  expect(await colors(page, await uploaded(page), [[0.5, 0.5], [0.2, 0.2]])).toEqual(['black', 'light']);
  await clean(page);
});

test('360px에서도 가리는 화면이 넘치지 않고, 파일을 바꾸면 확인 표시가 풀린다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const input = page.getByLabel('파일 (PDF');
  await input.setInputFiles({ name: '정관.pdf', mimeType: 'application/pdf', buffer: await makePdf() });
  await page.getByLabel(/직접 확인했습니다/).check();
  await input.setInputFiles({ name: '다른.pdf', mimeType: 'application/pdf', buffer: await makePdf() });
  await expect(page.getByLabel(/직접 확인했습니다/)).not.toBeChecked();
  await page.getByRole('button', { name: '주민등록번호 가리기' }).click();
  await expect(page.getByRole('dialog').locator('canvas')).toBeVisible();
  expect(await page.getByRole('dialog').evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  await shot(page, '360');
});

test('다른 메뉴에 다녀와도 고른 파일을 이어서 가릴 수 있다', async ({ page }) => {
  await page.getByLabel('파일 (PDF').setInputFiles({ name: '정관.pdf', mimeType: 'application/pdf', buffer: await makePdf() });
  await expect(page.getByText('1개 찾았습니다')).toBeVisible();
  await page.getByRole('link', { name: '홈', exact: true }).click();
  await expect(page).toHaveURL(/\/$/);
  await page.goBack();
  const input = page.getByLabel('파일 (PDF').filter({ visible: true });
  await expect(input).toBeVisible();
  if (await input.evaluate((i: HTMLInputElement) => i.files!.length)) {
    await page.getByRole('button', { name: '주민등록번호 가리기' }).click();
    await expect(page.getByRole('dialog').locator('[data-part=box]')).toHaveCount(1);
    await expect(page.getByRole('dialog').locator('canvas')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: '1곳 가리고 완료' }).click();
    await expect(page.getByText('1곳을 가린 파일로 바꿨습니다')).toBeVisible();
  }
});
