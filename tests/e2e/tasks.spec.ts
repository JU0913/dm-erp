import { expect, test } from '@playwright/test';
import { login } from './helpers';

const NAME = `가상촉구${Date.now().toString().slice(-6)}`;
const iso = (date: Date) => date.toISOString().slice(0, 10);

test('입사일로 계산한 촉구 기한이 나오고, 처리하면 사라졌다가 취소하면 돌아온다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  // 1차 촉구 기간이 며칠 전에 시작된 직원: 약 9개월 5일 전 입사
  const hired = new Date(Date.now() + 9 * 3_600_000);
  hired.setUTCDate(Math.min(hired.getUTCDate(), 28));
  hired.setUTCMonth(hired.getUTCMonth() - 9);
  hired.setUTCDate(hired.getUTCDate() - 3);
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름').fill(NAME);
  await page.getByLabel('입사일').fill(iso(hired));
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();

  await page.goto('/tasks');
  const link = page.getByRole('link', { name: `월차 1차 촉구서 · ${NAME}` });
  await expect(link).toContainText('D-');
  await link.click();
  await expect(page.getByText('종이로 직접 주고')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/tasks.png', fullPage: true });
  await page.getByRole('link', { name: '촉구서 작성' }).click();
  await expect(page.getByRole('heading', { name: '월차 1차 촉구서 (1년 미만) 작성' })).toBeVisible();
  await expect(page.locator('iframe:visible')).toBeVisible();
  await expect(page.getByRole('combobox', { name: '성명' })).toHaveValue(NAME);
  await expect(page.getByLabel('발생 일수')).toHaveValue('9');
  await page.getByLabel('사용 일수').fill('4');
  await page.getByLabel('미사용(잔여) 일수').fill('5');
  await expect(page.locator('iframe:visible').contentFrame().getByText('5일', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL(/\/documents\?id=/);
  await page.getByRole('link', { name: '할 일로 돌아가기' }).click();
  await expect(page.getByRole('link', { name: '작성 중인 촉구서 열기' })).toBeVisible();
  await page.getByLabel('처리 결과').selectOption('skipped');
  await page.getByRole('button', { name: '처리 기록' }).click();
  await expect(page.getByText('필요 없는 이유를 메모에')).toBeVisible();
  await page.getByLabel('처리 결과').selectOption('done');
  await page.getByRole('button', { name: '처리 기록' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByText(/처리한 일 \d+건 보기/).click();
  await expect(link).toContainText('완료');
  // 촉구서를 준 직원은 사용 계획서 확인이 나오고, 회신 기한 전에는 '안 냄'으로 적을 수 없다.
  const plan = page.getByRole('link', { name: `사용 계획서 확인 · ${NAME}` }).first();
  await plan.click();
  await page.getByLabel('처리 결과').selectOption('reply_none');
  await page.getByRole('button', { name: '처리 기록' }).click();
  await expect(page.getByText('까지는 계획서를 낼 수 있습니다')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/tasks-reply.png', fullPage: true });
  await page.getByLabel('처리 결과').selectOption('reply_full');
  await page.getByRole('button', { name: '처리 기록' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByText(/그 뒤의 할 일 \d+건 보기/).click();
  await expect(page.getByRole('link', { name: `월차 추가 촉구서 · ${NAME}` })).toBeVisible();
  await expect(page.getByRole('link', { name: `월차 2차 지정 통보서 · ${NAME}` })).toHaveCount(0);
  await page.getByText(/처리한 일 \d+건 보기/).click();
  await expect(page.getByRole('link', { name: `사용 계획서 확인 · ${NAME} (모두 냄)` })).toBeVisible();
  await link.click();
  await page.getByRole('button', { name: '처리 취소' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await expect(link).toContainText('D-');

  await page.goto('/tasks?new');
  await page.getByLabel('할 일', { exact: false }).first().fill(`${NAME} 확인`);
  await page.getByLabel('시작일').fill('2099-01-02');
  await page.getByLabel('마감일').fill('2099-01-01');
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await expect(page.getByText('마감일은 시작일보다 빠를 수 없습니다')).toBeVisible();
  const day = iso(new Date(Date.now() + 9 * 3_600_000));
  await page.getByLabel('시작일').fill(day);
  await page.getByLabel('마감일').fill(day);
  await page.getByLabel('바로 갈 화면').selectOption('/documents/new?template=seal_registration');
  await page.getByRole('button', { name: '추가', exact: true }).click();
  const own = page.getByRole('link', { name: `${NAME} 확인` });
  await expect(own).toContainText('오늘 마감');
  await own.click();
  await page.getByRole('link', { name: '수정', exact: true }).click();
  await page.getByLabel('위험도').selectOption('높음');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: `${NAME} 확인` })).toBeVisible();
  await expect(own).toContainText('위험 높음');
  await page.screenshot({ path: 'test-results/screens/tasks-priority.png', fullPage: true });
  await own.click();
  await expect(page.getByRole('link', { name: '사용인감계 작성 열기' })).toHaveAttribute('href', '/documents/new?template=seal_registration');
  await page.getByRole('button', { name: '삭제' }).click();
  await expect(own).toHaveCount(0);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: /지금 할 일 \d+건/ })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/home-tasks.png', fullPage: true });
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/tasks');
  await expect(link).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/screens/tasks-m.png' });
});

test('직원에게는 할 일 메뉴가 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await expect(page.getByRole('link', { name: '할 일' })).toHaveCount(0);
  await page.goto('/tasks');
  await expect(page.getByRole('link', { name: '할 일 추가' })).toHaveCount(0);
});
