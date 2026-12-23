import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('큰 메뉴는 하나만 펼쳐지고, 뒤로 버튼으로 돌아간다', async ({ page }) => {
  await login(page, 'admin@example.test');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  const group = (name: string) => nav.getByRole('button', { name, exact: true });
  await group('인사급여').click();
  await expect(nav.getByRole('link', { name: '직원', exact: true })).toBeVisible();
  await group('설정').click();
  await expect(group('인사급여')).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('link', { name: '변경 기록' })).toBeInViewport();
  await group('설정').click();
  await expect(group('설정')).toHaveAttribute('aria-expanded', 'false');

  await group('자동차정비사업').click();
  await expect(nav.getByText('안전보건관리')).toBeVisible();
  await expect(nav.getByRole('link', { name: '폐기물' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/screens/m1.png' });
  await group('준비중 메뉴').click();
  await expect(nav.getByRole('link', { name: '폐기물' })).toBeVisible();
  await group('준비중 메뉴').click();

  await expect(page.getByRole('button', { name: '뒤로 가기' })).toHaveCount(0); // 홈에는 없다
  await group('인사급여').click();
  await nav.getByRole('link', { name: '직원', exact: true }).click();
  await expect(page.getByRole('heading', { name: '직원', exact: true })).toBeVisible();
  await group('회사관리').click();
  await nav.getByRole('link', { name: '법인정보' }).click();
  await expect(page).toHaveURL(/\/corp\/profile/);
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await expect(page).toHaveURL(/\/hr\/employees/);
  await expect(group('인사급여')).toHaveAttribute('aria-expanded', 'true');
  await expect(group('회사관리')).toHaveAttribute('aria-expanded', 'false');
});

test('전체 검색으로 화면, 직원, 양식, 할 일을 찾아간다', async ({ page }) => {
  await login(page, 'admin@example.test');
  const NAME = `가상검색${Date.now().toString().slice(-6)}`;
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름').fill(NAME);
  await page.getByLabel('입사일').fill('2020-01-02');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();

  const box = page.getByRole('combobox', { name: '전체 검색' });
  const results = page.getByRole('listbox', { name: '검색 결과' });
  await box.fill('월차');
  await expect(results.getByRole('option', { name: /^남은 연차/ })).toBeVisible();
  await box.fill('재직');
  await results.getByRole('option', { name: /^재직증명서 작성/ }).click();
  await expect(page.getByRole('heading', { name: '재직증명서 작성' })).toBeVisible();
  await expect(box).toHaveValue('');

  await box.fill(`${NAME} 연차`);
  await expect(results.getByRole('option').first()).toContainText(`${NAME} 남은 연차`);
  await expect(results.getByRole('option', { name: /1차 촉구서/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/n1.png' });
  await box.press('Enter');
  await expect(page).toHaveURL(/\/hr\/leave\/balance\?id=/);
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();

  await box.fill('100%_없는것');
  await expect(page.getByText('에 맞는 것이 없습니다')).toBeVisible();
  await box.press('Escape');
  await expect(results).toHaveCount(0);

  await page.setViewportSize({ width: 360, height: 800 });
  await box.fill(NAME);
  await expect(results.getByRole('option').first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/screens/n2.png' });
});

test('직원의 검색에는 권한이 없는 자료가 나오지 않는다', async ({ page }) => {
  await login(page, 'staff@example.test');
  const response = await page.request.post('/api/search', { data: { q: '가상' } });
  const { hits } = await response.json();
  expect(hits.filter((h: { kind: string }) => ['직원', '할 일'].includes(h.kind))).toEqual([]);
  await page.getByRole('combobox', { name: '전체 검색' }).fill('변경 기록');
  await expect(page.getByText('에 맞는 것이 없습니다')).toBeVisible();
});

test('월별 확인서 서명이 할 일에 나오고, 확인서 만들기로 이어진다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  await page.goto('/tasks?id=confirm%3A2027-01');
  await expect(page.getByRole('heading', { name: '2027년 1월 연차 확인서 서명 받기' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/n3.png' });
  const open = page.getByRole('link', { name: '작성 중인 확인서 열기' });
  if (await page.getByRole('link', { name: '확인서 만들기' }).waitFor({ timeout: 5000 }).then(() => true, () => false)) {
    await page.getByRole('link', { name: '확인서 만들기' }).click();
    await page.getByRole('button', { name: '저장', exact: true }).click();
    await expect(page).toHaveURL(/\/documents\?id=/);
    await page.getByRole('link', { name: '할 일로 돌아가기' }).click();
  }
  await expect(open).toBeVisible();
  await page.getByRole('button', { name: '처리 기록' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.goto('/tasks?id=confirm%3A2027-01');
  await page.getByRole('button', { name: '처리 취소' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
});
