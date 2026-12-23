import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('산업재해를 여러 건 적으면 교육 대상·기준과 할 일에 자동으로 나온다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  const NAME = `가상사고${Date.now() % 1_000_000}`;
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  await login(page, 'admin@example.test');
  await page.goto('/settings/users');
  const people = page.getByRole('region', { name: '산업재해를 볼 수 있는 사람' }).getByRole('listitem').filter({ hasText: 'admin@example.test' });
  await expect(people).toBeVisible();
  if (await people.getByRole('button', { name: '권한 거두기' }).isVisible()) {
    await people.getByRole('button', { name: '권한 거두기' }).click();
    await expect(people).toContainText('볼 수 없음');
  }
  await page.goto('/safety/accidents');
  await page.getByRole('link', { name: '사용자·권한 열기' }).click();
  await people.getByRole('button', { name: '볼 수 있게 하기' }).click();
  await expect(people).toContainText('볼 수 있음');

  for (const [i, extra] of ['', '둘'].entries()) {
    await page.goto('/safety/accidents?new');
    await page.getByLabel('다친 사람').selectOption('명단에 없는 사람');
    await page.getByLabel('이름').fill(NAME + extra);
    await page.getByLabel('사고가 난 날').fill(today);
    await page.getByLabel('사고 내용').fill('900101-1234567');
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByText('주민등록번호로 보이는 값')).toBeVisible();
    await page.getByLabel('사고 내용').fill('가상으로 공구를 떨어뜨림');
    await page.getByLabel('병원 소견으로 쉬어야 하는 기간').selectOption(i ? '3일 미만' : '3일 이상');
    if (!i) await page.screenshot({ path: 'test-results/screens/x1.png', fullPage: true });
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page.getByRole('heading', { name: `${NAME}${extra} 님 사고` })).toBeVisible();
  }
  await page.getByRole('link').filter({ has: page.getByText(NAME, { exact: true }) }).click();
  await expect(page.getByText('산업재해조사표 제출 기한은')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/x2.png', fullPage: true });

  await page.goto('/training/settings');
  await expect(page.getByText(new RegExp(`${year}년 산재 \\d+건이 기록되어 줄일 수 없습니다`))).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/x3.png' });
  await page.goto('/tasks');
  await page.getByRole('link', { name: /산업재해조사표 제출/ }).first().click();
  await page.getByRole('link', { name: '산업재해 기록 열기' }).click();
  await expect(page.getByRole('heading', { name: `${NAME} 님 사고` })).toBeVisible();
  await page.getByRole('link', { name: '수정' }).click();
  await page.getByLabel('산업재해조사표 낸 날').fill(today);
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('산업재해조사표 제출 기한은')).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.setViewportSize({ width: 1280, height: 720 });
  for (const extra of ['', '둘']) {
    await page.goto('/safety/accidents');
    await page.getByRole('link').filter({ has: page.getByText(NAME + extra, { exact: true }) }).click();
    await page.getByRole('button', { name: '삭제' }).click();
    await expect(page).toHaveURL(/\/safety\/accidents$/);
  }
});

test('직원은 산업재해를 볼 수 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/safety/accidents');
  await expect(page.getByText('산업재해 적기')).toHaveCount(0);
  await expect(page.getByRole('link', { name: '산업재해', exact: true })).toHaveCount(0);
});
