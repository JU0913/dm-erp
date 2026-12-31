import { readFileSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { login } from './helpers';

// 영수증은 모두 가상이다(tests/fixtures).
const run = String(Date.now()).slice(-6);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const file = (name: string, as: string) => ({ name: as, mime: 'image/jpeg', data: readFileSync(`tests/fixtures/${name}.jpg`).toString('base64') });
/** 진짜로 끌어다 놓는 것과 같은 사건을 만든다. */
async function drop(target: Locator, files: { name: string; mime: string; data: string }[]) {
  const transfer = await target.page().evaluateHandle((list) => {
    const t = new DataTransfer();
    for (const f of list) t.items.add(new File([Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0))], f.name, { type: f.mime }));
    return t;
  }, files);
  await target.dispatchEvent('dragover', { dataTransfer: transfer });
  await target.dispatchEvent('drop', { dataTransfer: transfer });
}
const box = (page: Page) => page.getByRole('dialog', { name: '서류 넣기' });
test.beforeEach(async ({ page }) => { page.on('dialog', (d) => d.accept()); await page.setViewportSize({ width: 1440, height: 900 }); await login(page, 'admin@example.test'); });

test('원천세를 등록하고, 영수증을 놓으면 읽어서 완료하고, 재무·회계에서 다시 본다', async ({ page }) => {
  test.setTimeout(120_000);
  const outside: string[] = [];
  page.on('request', (r) => { if (!/^(http:\/\/(localhost|127\.0\.0\.1)[:/]|data:|blob:)/.test(r.url())) outside.push(r.url()); });
  const title = `2026년 12월분 원천세 납부 ${run}`;
  const quick = page.getByRole('region', { name: '빠른 업무등록' });
  await quick.getByLabel('업무 이름').fill(title);
  await expect(quick.getByLabel('넣을 목록')).toHaveValue('taxes');
  await expect(quick.getByLabel('마감일')).toHaveValue('2027-01-11');
  await expect(quick.getByText('다음 달 10일')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/i-quick.png' });
  await quick.getByRole('button', { name: '등록' }).click();
  await expect(page).toHaveURL(/\/work\/taxes\?id=/);
  const url = page.url();
  const detail = page.getByLabel('상세').filter({ visible: true });
  await expect(detail).toContainText('2026년 12월분');
  await page.screenshot({ path: 'test-results/screens/i-record.png' });
  await page.goto('/tasks');
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(title) }).first()).toBeVisible();

  // 아무 화면에서나 놓는다
  await page.goto('/dept/finance');
  await drop(page.getByRole('main'), [file('receipt-tax', 'IMG_0001.jpg')]);
  const row = box(page).getByRole('listitem', { name: 'IMG_0001.jpg' });
  await expect(row.getByText('원천세 납부 영수증')).toBeVisible({ timeout: 60_000 });
  await expect(row.getByLabel('들어갈 목록')).toHaveValue('taxes');
  await expect(row.getByLabel('어느 업무').locator('option:checked')).toContainText(title);
  await expect(row.getByLabel('금액(원)')).toHaveValue('1,234,560');
  await expect(row.getByLabel('귀속 기간')).toHaveValue('2026년 12월분');
  await expect(row.getByLabel('완료 처리')).toBeChecked();
  await row.getByLabel(/끝낸 날/).fill(today);
  await page.screenshot({ path: 'test-results/screens/i-dialog.png' });
  const save = box(page).getByRole('button', { name: '1건 저장' });
  await expect(save).toBeDisabled(); // 확인해야 저장된다
  await box(page).getByRole('checkbox').check();
  await save.click();
  await expect(row.getByText(/세금·세무신고 · .*완료/)).toBeVisible();
  await box(page).getByRole('button', { name: '닫기' }).last().click();
  expect(outside).toEqual([]); // 서류를 읽는 동안 바깥으로 나간 것이 없다

  await page.goto('/tasks');
  await expect(page.getByRole('region', { name: '할 일 목록' }).getByRole('link', { name: new RegExp(title) })).toHaveCount(0);
  await page.goto('/dept/finance');
  await page.getByRole('navigation', { name: '주 메뉴' }).first().getByRole('link', { name: '납부 영수증·증빙' }).click();
  await page.getByRole('link', { name: '원천세', exact: true }).click();
  await page.getByRole('link', { name: title }).click();
  const scan = page.getByRole('img', { name: `${title} 스캔본` });
  await expect(scan).toBeVisible();
  expect(await scan.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(500);
  await expect(page.getByRole('row', { name: new RegExp(title) })).toContainText('1,234,560원');
  await page.screenshot({ path: 'test-results/screens/i-receipts.png' });

  // 같은 파일은 두 번 들어가지 않는다
  await drop(page.getByRole('main'), [file('receipt-tax', '다른이름.jpg')]);
  const again = box(page).getByRole('listitem', { name: '다른이름.jpg' });
  await expect(again.getByLabel('어느 업무').locator('option:checked')).toContainText('완료됨', { timeout: 60_000 });
  await expect(again.getByLabel('파일만 붙이기')).toBeChecked();
  await box(page).getByRole('checkbox').check();
  await box(page).getByRole('button', { name: '1건 저장' }).click();
  await expect(again.getByText('같은 파일이 이미 있습니다')).toBeVisible();
  await page.goto(url);
  await detail.getByRole('button', { name: '삭제', exact: true }).first().click();
});

test('여러 장을 한꺼번에 놓으면 따로 읽고, 주민등록번호가 보이면 가린 뒤에만 저장된다', async ({ page }) => {
  test.setTimeout(120_000);
  await drop(page.getByRole('main'), [file('receipt-card', `카드${run}.jpg`), file('receipt-resident', `번호${run}.jpg`), { name: '문서.hwp', mime: 'application/octet-stream', data: 'AAAA' }]);
  await expect(page.getByText('나머지는 뺐습니다')).toBeVisible();
  const [card, secret] = [box(page).getByRole('listitem', { name: `카드${run}.jpg` }), box(page).getByRole('listitem', { name: new RegExp(`^번호${run}`) })];
  await expect(card.getByText('지출 영수증')).toBeVisible({ timeout: 60_000 });
  await expect(card.getByLabel('들어갈 목록')).toHaveValue('expenses');
  await expect(card.getByLabel('금액(원)')).toHaveValue('33,000');
  await expect(secret.getByText('주민등록번호로 보이는 글자가 있습니다')).toBeVisible({ timeout: 60_000 });
  await box(page).getByRole('checkbox').check();
  await expect(box(page).getByRole('button', { name: '2건 저장' })).toBeDisabled();
  const cover = async (top: number, bottom: number) => {
    await secret.getByRole('button', { name: '가리기' }).click();
    const editor = page.getByRole('dialog', { name: '주민등록번호 가리기' });
    const sheet = editor.locator('[data-part=sheet]');
    await expect(sheet.locator('canvas')).toBeVisible();
    const b = (await sheet.boundingBox())!;
    await page.mouse.move(b.x + b.width * 0.03, b.y + b.height * top); await page.mouse.down(); await page.mouse.move(b.x + b.width * 0.7, b.y + b.height * bottom, { steps: 4 }); await page.mouse.up();
    await editor.getByRole('button', { name: '1곳 가리고 완료' }).click();
  };
  await cover(0.3, 0.36); // 엉뚱한 줄을 가리면 다시 읽어 알려준다
  await expect(secret.getByText('번호가 아직 보입니다')).toBeVisible({ timeout: 30_000 });
  await cover(0.18, 0.25);
  await expect(secret.getByText('가린 파일로 바꿨습니다')).toBeVisible({ timeout: 30_000 });
  await secret.getByRole('button', { name: '빼기' }).click();
  await card.getByLabel('업무 이름').fill(`가상 볼트 구입 ${run}`);
  await box(page).getByRole('checkbox').check();
  await box(page).getByRole('button', { name: '1건 저장' }).click();
  await card.getByRole('link', { name: '열기' }).click();
  await expect(page).toHaveURL(/\/work\/expenses\?id=/);
  const detail = page.getByLabel('상세').filter({ visible: true });
  await expect(detail).toContainText('33,000');
  await expect(detail).toContainText('완료');
  await detail.getByRole('button', { name: '삭제', exact: true }).first().click();
});

test('올리는 칸 위에 놓으면 그 칸으로 들어간다', async ({ page }) => {
  await page.goto('/corp/papers');
  await page.getByText(/올리기|등록/).first().waitFor();
  const field = page.locator('main:visible input[type=file]').first();
  if (!(await field.isVisible())) await page.getByRole('main').getByRole('link', { name: /올리기|등록|추가/ }).first().click();
  await drop(page.locator('main:visible form:has(input[type=file])').first(), [file('receipt-card', '사업자등록증.jpg')]);
  await expect(box(page)).toBeHidden();
  expect(await page.locator('main:visible input[type=file]').first().evaluate((i: HTMLInputElement) => i.files?.[0]?.name)).toBe('사업자등록증.jpg');
  await expect(page.getByText('사진이나 스캔한 파일은 번호를 자동으로')).toBeVisible();
});

test('360px에서도 넘치지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/finance/receipts');
  await page.waitForLoadState('networkidle');
  await page.getByLabel('넣을 서류').setInputFiles('tests/fixtures/receipt-card.jpg');
  await expect(box(page).getByLabel('들어갈 목록')).toBeVisible({ timeout: 60_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  expect(await box(page).evaluate((d) => d.scrollWidth - d.clientWidth)).toBeLessThanOrEqual(0);
  await page.screenshot({ path: 'test-results/screens/i-360.png' });
});
