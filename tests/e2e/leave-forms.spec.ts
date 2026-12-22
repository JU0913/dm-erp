import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('월별 기록에서 확인서와 합의서를 만든다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  await page.goto('/hr/leave?y=2098&m=1');
  await page.getByRole('link', { name: '1월 확인서 만들기' }).click();
  await expect(page.getByRole('heading', { name: '월별 연차 사용 확인서 작성' })).toBeVisible();
  await expect(page.getByText('아직 끝나지 않았습니다')).toBeVisible();
  await expect(page.locator('iframe:visible').contentFrame().getByRole('heading', { name: '2098년 1월 조기퇴근·연차 사용 확인서' })).toBeVisible();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL(/\/documents\?id=/);
  await page.screenshot({ path: 'test-results/screens/f1.png', fullPage: true });

  await page.goto('/documents/new?leave=2098');
  await expect(page.getByRole('heading', { name: '연차휴가 대체사용 합의서 작성' })).toBeVisible();
  await expect(page.getByText('회사가 정한 날입니다')).toBeVisible();
  const frame = page.locator('iframe:visible').contentFrame();
  await expect(frame.getByRole('heading', { name: '2098년 조기퇴근 계획표' })).toBeVisible();
  await expect(frame.getByRole('heading', { name: '근로자대표 선임서' })).toBeVisible();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL(/\/documents\?id=/);
});

test('직원은 합의서와 확인서를 만들 수 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/documents/new?leave=2098-01');
  await expect(page.getByRole('heading', { name: '어떤 문서를 만들까요?' })).toBeVisible();
  await expect(page.getByRole('link', { name: '월별 연차 사용 확인서' })).toHaveCount(0);
});
