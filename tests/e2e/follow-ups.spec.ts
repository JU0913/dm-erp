import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

const day = (n: number) => new Date(Date.now() + 9 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
const run = String(Date.now()).slice(-6);
const main = (page: Page) => page.getByRole('main');
const remove = async (page: Page, url: string) => { await page.goto(url); await page.getByLabel('상세').getByRole('button', { name: '삭제', exact: true }).click(); await expect(page).not.toHaveURL(url); };
test.beforeEach(async ({ page }) => { page.on('dialog', (d) => d.accept()); await login(page, 'admin@example.test'); });

test('업무 등록 창이 이름에 맞는 목록으로 들어간다', async ({ page }) => {
  const title = `가상 원천세 납부 ${run}`;
  await page.getByRole('button', { name: '업무 등록' }).click();
  const quick = page.getByRole('dialog', { name: '업무 등록' });
  await quick.getByLabel('업무 이름').fill(title);
  await expect(quick.getByLabel('넣을 목록')).toHaveValue('taxes');
  await quick.getByLabel('마감일').fill(day(5));
  await page.screenshot({ path: 'test-results/screens/quick.png' });
  await quick.getByRole('button', { name: '등록' }).click();
  await expect(page).toHaveURL(/\/work\/taxes\?id=/);
  const url = page.url();
  await page.goto('/work/taxes?view=list');
  await expect(main(page).getByText(title).first()).toBeVisible();
  await page.goto('/tasks');
  await expect(main(page).getByRole('link', { name: new RegExp(title) }).first()).toBeVisible();
  await remove(page, url);
});

test('더 적을 것이 있는 목록은 이름과 날짜가 채워진 등록 화면이 열린다', async ({ page }) => {
  await page.getByRole('button', { name: '업무 등록' }).click();
  const quick = page.getByRole('dialog', { name: '업무 등록' });
  await quick.getByLabel('업무 이름').fill(`가상 리프트 점검 ${run}`);
  await quick.getByLabel('마감일').fill(day(9));
  await quick.getByRole('button', { name: '등록' }).click();
  await expect(page).toHaveURL(/\/work\/inspections\?new/);
  await expect(page.getByLabel('점검·검사 항목')).toHaveValue('lift');
  await expect(page.getByRole('textbox', { name: '점검할 리프트 (필수)' })).toHaveValue(`가상 리프트 점검 ${run}`);
  await expect(page.getByLabel(/검사 예정일/)).toHaveValue(day(9));
  await page.screenshot({ path: 'test-results/screens/quick-check.png', fullPage: true });
});

test('할 일에만 있던 업무를 목록으로 옮긴다', async ({ page }) => {
  const title = `가상 폐유 처리 ${run}`;
  await page.goto('/tasks?new');
  await page.getByRole('textbox', { name: '할 일 (필수)' }).fill(title);
  await expect(page.getByLabel('넣을 목록')).toHaveValue('waste');
  await page.getByLabel('넣을 목록').selectOption('');
  await page.getByLabel(/^마감일/).fill(day(4));
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await main(page).getByRole('link', { name: new RegExp(title) }).first().click();
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await page.getByText('관리 목록으로 옮기기').click();
  await expect(page.getByLabel('넣을 목록')).toHaveValue('waste');
  await page.screenshot({ path: 'test-results/screens/move.png', fullPage: true });
  await page.getByRole('button', { name: '옮기기', exact: true }).click();
  await expect(page).toHaveURL(/\/work\/waste\?id=/);
  const url = page.url();
  await page.goto('/tasks');
  await expect(main(page).getByRole('link', { name: new RegExp(title) })).toHaveCount(1);
  await remove(page, url);
});

test('임원을 등록하면 변경등기가 할 일에 나오고, 등기한 날을 적으면 사라진다', async ({ page }) => {
  await page.goto('/work/officers?new');
  await page.locator('input[name=title]').fill(`가상임원${run}`);
  await page.getByLabel('직책').selectOption('감사');
  await page.getByLabel('취임한 날').fill(day(-1));
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/\/work\/officers\?id=/);
  const url = page.url();
  await page.goto('/tasks');
  await main(page).getByRole('link', { name: /임원 변경등기 · 감사/ }).first().click();
  await expect(page.getByLabel('상세')).toContainText('등기한 날을 적으면');
  await page.screenshot({ path: 'test-results/screens/follow.png', fullPage: true });
  await page.getByLabel('상세').getByRole('link', { name: '임원 기록 열기' }).click();
  await page.getByLabel('등기한 날').fill(day(0));
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByLabel('등기한 날')).toHaveCount(0);
  await page.goto('/tasks');
  await expect(main(page).getByRole('link', { name: /임원 변경등기 · 감사/ })).toHaveCount(0);
  await remove(page, url);
});

test('입사한 직원의 근로계약서와 취득신고를 챙긴다', async ({ page }) => {
  const name = `가상입사${run}`;
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름').fill(name);
  await page.getByLabel('입사일').fill(day(0));
  await page.getByRole('button', { name: '저장' }).click();
  await page.getByRole('navigation', { name: '직원 정보' }).getByRole('link', { name: '입퇴사' }).click();
  const box = page.getByRole('region', { name: '입사 처리' });
  await expect(box).toContainText('4대보험 취득신고');
  await page.screenshot({ path: 'test-results/screens/hire.png', fullPage: true });
  await box.getByText('신고했으면 체크하기').click();
  await box.getByRole('button', { name: '신고함' }).click();
  await expect(box.getByLabel('했음')).toHaveCount(1);
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/tasks?new');
  await expect(page.getByLabel('넣을 목록')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.goto('/');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
