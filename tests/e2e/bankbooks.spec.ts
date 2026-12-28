import { expect, test } from '@playwright/test';
import { login } from './helpers';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
test('통장사본을 올리고 고른 것만 한 파일로 인쇄한다', async ({ page }) => {
  await login(page, 'admin@example.test');
  const form = page.getByRole('region', { name: '통장사본 올리기' });
  const upload = async (bank: string, note = '') => {
    await page.goto('/corp/bankbooks');
    await form.getByLabel('은행').fill(bank);
    await form.getByLabel('메모').fill(note);
    await form.locator('input[type=file]').setInputFiles({ name: '가상통장.png', mimeType: 'image/png', buffer: PNG });
    await form.getByRole('checkbox', { name: /주민등록번호가 없거나/ }).check();
    await form.getByRole('button', { name: '올리기', exact: true }).click();
  };
  await upload('가상은행', '111-222-333333');
  await expect(form.getByRole('alert')).toContainText('계좌번호를 적지 마세요');
  for (const bank of ['가상은행', '시험은행']) { await upload(bank); await expect(page.getByLabel(`${bank} 고르기`)).toBeVisible(); }
  const print = page.getByRole('form', { name: '통장사본 인쇄' });
  await print.getByLabel('가상은행 고르기').uncheck();
  const [opened] = await Promise.all([page.context().waitForEvent('request', (r) => r.url().includes('/corp/bankbooks/print')), print.getByRole('button', { name: '체크한 통장 인쇄' }).click()]);
  expect(new URL(opened.url()).searchParams.getAll('id')).toHaveLength(1);
  const pdf = await page.request.get(opened.url());
  expect([pdf.status(), pdf.headers()['content-type']]).toEqual([200, 'application/pdf']);
  expect((await page.request.get('/corp/bankbooks/print')).status()).toBe(400);
});
