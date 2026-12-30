import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('큰 메뉴는 하나만 펼쳐지고, 뒤로 버튼으로 돌아간다', async ({ page }) => {
  await login(page, 'admin@example.test');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  const fold = (name: string) => nav.getByRole('button', { name: `${name} 하위 메뉴`, exact: true });
  const settings = nav.getByRole('button', { name: '환경설정', exact: true });
  await fold('인사·노무관리').click();
  await expect(nav.getByRole('link', { name: '직원명부·인사정보', exact: true })).toBeVisible();
  await settings.click();
  await expect(fold('인사·노무관리')).toHaveAttribute('aria-expanded', 'false');
  await expect(nav.getByRole('link', { name: '변경 기록' })).toBeInViewport();
  await settings.click();
  await expect(settings).toHaveAttribute('aria-expanded', 'false');

  await expect(page.getByRole('button', { name: '뒤로 가기' })).toHaveCount(0); // 홈에는 없다
  await fold('인사·노무관리').click();
  await nav.getByRole('link', { name: '직원명부·인사정보', exact: true }).click();
  await expect(page.getByRole('heading', { name: '직원명부·인사정보', exact: true })).toBeVisible();
  await fold('법인·법무관리').click();
  await nav.getByRole('link', { name: '법인정보·사업장' }).click();
  await expect(page).toHaveURL(/\/corp\/profile/);
  await page.getByRole('navigation', { name: '법인정보·사업장 탭' }).getByRole('link', { name: '사업장' }).click();
  await expect(page).toHaveURL(/\/business\/sites/);
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await page.getByRole('button', { name: '뒤로 가기' }).click();
  await expect(page).toHaveURL(/\/hr\/employees/);
  await expect(fold('인사·노무관리')).toHaveAttribute('aria-expanded', 'true');
  await expect(fold('법인·법무관리')).toHaveAttribute('aria-expanded', 'false');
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
  await page.goto('/tasks?id=confirm%3A2026-12');
  await expect(page.getByRole('heading', { name: '2026년 12월 연차대장(확인서) 서명 받기' })).toBeVisible();
  await expect(page.getByLabel('상세').getByRole('link', { name: '연차 파일 열기' })).toHaveAttribute('href', '/hr/links');
  await page.goto('/tasks?id=confirm%3A2027-01');
  await expect(page.getByRole('heading', { name: '2027년 1월 연차대장(확인서) 서명 받기' })).toBeVisible();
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
