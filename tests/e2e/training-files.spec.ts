import { expect, test, type Page } from '@playwright/test';
import { PDFDocument } from 'pdf-lib';
import { login } from './helpers';

const PLACE = `가상 게시판 ${Date.now().toString().slice(-6)}`;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/f-${name}.png` });
const picture = async (page: Page, color: string, width: number, height: number) => Buffer.from(await page.evaluate(([c, w, h]) => {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = [Number(w), Number(h)];
  const context = canvas.getContext('2d')!;
  context.fillStyle = String(c); context.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.95).split(',')[1];
}, [color, width, height]), 'base64');
/** 인쇄 창에 나오는 문서를 그대로 PDF로 만들어 쪽수를 센다. */
async function pages(page: Page) {
  const html = (await page.locator('iframe').getAttribute('srcdoc'))!;
  const paper = await page.context().newPage();
  await paper.goto('/login'); // 사진 주소를 같은 서버에서 찾게 한다
  await paper.setContent(html, { waitUntil: 'networkidle' });
  const file = await paper.pdf({ preferCSSPageSize: true, printBackground: true });
  await paper.close();
  const pdf = await PDFDocument.load(file);
  return { count: pdf.getPageCount(), wide: pdf.getPage(0).getWidth() > pdf.getPage(0).getHeight() };
}
test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'admin@example.test');
});

test('장애인 인식개선은 게시자료 2장을 인쇄하고, 사진만 올리면 사진첨부 양식에 들어간다', async ({ page }) => {
  await page.goto('/training?id=disability');
  await expect(page.getByText('게시로 인정되는 것은 고용노동부가 보급한 자료입니다')).toBeVisible();
  await page.getByRole('link', { name: '교육 기록하기' }).click();
  await page.getByLabel('게시한 곳').fill(PLACE);
  await page.getByRole('button', { name: '저장', exact: true }).filter({ visible: true }).click();
  await expect(page.getByText(PLACE)).toBeVisible();
  await expect(page.getByRole('link', { name: '교육일지·서명부 만들기' }).filter({ visible: true })).toHaveCount(0);
  await expect(page.getByText('사진 아직 없음')).toBeVisible();
  const session = page.url();
  // 큰 사진은 줄여서 올린다
  await page.getByLabel('사진 올리기 (여러 장 가능)').setInputFiles([
    { name: '게시 전경.jpg', mimeType: 'image/jpeg', buffer: await picture(page, '#3366aa', 4000, 3000) }, { name: '게시 가까이.jpg', mimeType: 'image/jpeg', buffer: await picture(page, '#aa6633', 1200, 1600) },
    { name: '메모.txt', mimeType: 'text/plain', buffer: Buffer.from('가상') }]);
  await expect(page.getByText('2개를 올렸습니다')).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(/메모\.txt: 사진은 JPG/)).toBeVisible();
  await expect(page.getByText('사진 있음')).toBeVisible();
  const src = await page.getByRole('img', { name: '게시 전경.jpg' }).getAttribute('src');
  expect(await page.evaluate(async (url) => (await createImageBitmap(await (await fetch(url!)).blob())).width, src)).toBe(2000);
  await shot(page, 'session');
  await page.goto((await page.getByRole('link', { name: '서류 한번에 인쇄' }).filter({ visible: true }).getAttribute('href'))!);
  const paper = page.locator('iframe').contentFrame();
  await expect(paper.getByRole('img', { name: '게시 전경.jpg' })).toBeVisible();
  await expect(paper.getByText(PLACE)).toBeVisible();
  await page.waitForTimeout(500);
  await page.screenshot({ path: 'test-results/screens/f-bundle.png', fullPage: true });
  expect(await pages(page)).toEqual({ count: 3, wide: false });
  await page.getByRole('button', { name: '✓ 사진첨부' }).click();
  await expect(paper.getByRole('img', { name: '게시 전경.jpg' })).toHaveCount(0);
  expect((await pages(page)).count).toBe(2);
  // 연간 일정표에서도 게시자료를 바로 인쇄한다
  await page.goto('/training/plan?y=2027');
  await expect(page.getByRole('link', { name: '장애인 인식개선 게시자료 인쇄' })).toHaveAttribute('href', /forms=poster/);
  await page.goto(session);
  await page.getByRole('button', { name: '삭제' }).first().click();
  await expect(page).toHaveURL(/\/training\/sessions$/);
});

test('교육마다 필요한 서류가 다르고, 세로와 가로 모두 쪽이 넘치지 않는다', async ({ page }) => {
  for (const [course, text, count] of [['pension', '퇴직연금 가입자교육 위탁 요청서', 2], ['harassment', '교육 참석자 서명부', 3], ['supervisor', '교 육 일 지', 3]] as const) {
    await page.goto(`/print/training?course=${course}&y=2027`);
    await expect(page.locator('iframe').contentFrame().getByRole('heading', { name: text })).toBeVisible();
    expect((await pages(page)).count, course).toBe(count);
  }
  await page.goto('/print/training?course=pension&y=2027&forms=request');
  await page.getByRole('link', { name: '가로로 바꾸기' }).click();
  await expect(page.getByRole('link', { name: '세로로 바꾸기' })).toBeVisible();
  expect((await pages(page)).wide).toBe(true);
});

test('큰 교육자료도 올라가고, 이름과 내용이 다른 파일은 막는다', async ({ page }) => {
  await page.goto('/training/files?id=privacy');
  const name = `가상자료${Date.now()}.pptx`;
  await page.getByLabel('교육자료 올리기').setInputFiles([
    { name, mimeType: 'application/octet-stream', buffer: Buffer.concat([Buffer.from([0x50, 0x4b, 0x03, 0x04]), Buffer.alloc(35 * 1024 * 1024)]) }, { name: '가짜.pdf', mimeType: 'application/pdf', buffer: Buffer.from('아님') }]);
  await expect(page.getByText('1개를 올렸습니다')).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/가짜\.pdf: 파일 내용이/)).toBeVisible();
  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row).toContainText('35.0MB');
  await shot(page, 'files');
  const start = Date.now();
  await page.goto('/training?id=privacy');
  await expect(page.getByRole('link', { name })).toBeVisible();
  expect(Date.now() - start).toBeLessThan(15_000);
  const answer = await page.request.get((await page.getByRole('link', { name }).getAttribute('href'))!);
  expect([answer.headers()['content-disposition'].split(';')[0], (await answer.body()).length]).toEqual(['attachment', 35 * 1024 * 1024 + 4]);
  await page.getByRole('listitem').filter({ hasText: name }).getByRole('button', { name: '삭제' }).click();
  await expect(page.getByRole('link', { name })).toHaveCount(0);
});

test('퇴직연금은 발송내역과 실시확인서를 따로 올린다', async ({ page }) => {
  await page.goto('/training?id=pension&rec');
  await expect(page.getByLabel('보낸 방법')).toBeVisible();
  await page.getByLabel('보낸 방법').fill('가상 이메일');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('발송내역 아직 없음')).toBeVisible();
  const kind = page.getByLabel('무슨 서류인가요');
  await expect(kind).toHaveValue('발송내역');
  const file = await PDFDocument.create();
  file.addPage([300, 300]);
  await page.getByLabel('PDF나 사진 (20MB까지)').setInputFiles({ name: '발송내역.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await file.save()) });
  await page.getByLabel(/직접 확인했습니다/).check();
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await expect(page.getByText('발송내역 있음')).toBeVisible();
  await expect(kind).toHaveValue('실시확인서');
  await shot(page, 'pension');
  await page.getByRole('button', { name: '삭제' }).first().click();
  await expect(page).toHaveURL(/\/training\/sessions$/);
});
