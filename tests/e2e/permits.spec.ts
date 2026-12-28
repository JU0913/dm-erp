import { expect, test } from '@playwright/test';
import { login } from './helpers';

const NAME = `가상 수질오염원 신고증명서 ${Date.now().toString().slice(-5)}`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');

test('갱신 기간이 없고 양도받은 증명서를 파일과 함께 등록한다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/work/permits?new');
  await page.getByLabel('인허가·증명서 이름').fill(NAME);
  await page.getByLabel('종류').selectOption('수질오염원');
  await page.getByLabel('발급받은 날').fill('2014-07-31');
  await page.getByLabel('이전 사업자').fill('가상 이전 사업자');
  await page.getByLabel('양도받은 날').fill('2026-05-01');
  await page.getByLabel(/갱신·만료일/).fill('2014-07-31');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('갱신 기간이 없는 증명서면 비워 두세요.')).toBeVisible();
  await page.getByLabel(/갱신·만료일/).fill('');
  await page.getByLabel(/증명서 파일/).setInputFiles({ name: '증명서.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('checkbox', { name: /주민등록번호가 없거나/ }).check();
  await page.screenshot({ path: 'test-results/screens/permit-form.png', fullPage: true });
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
  await expect(page.getByRole('img', { name: '증명서.png' })).toBeVisible();
  await expect(page.getByText('가상 이전 사업자')).toBeVisible();
  await expect(page.getByRole('listitem').filter({ has: page.getByRole('link', { name: new RegExp(NAME) }) }).first()).not.toContainText('기한 지남');
});
