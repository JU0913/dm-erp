import { expect, test, type Page } from '@playwright/test';

const MAIL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

async function requestLink(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('이메일로 로그인 링크 받기').fill(email);
  await page.getByRole('button', { name: '로그인 링크 보내기' }).click();
}

async function login(page: Page, email: string) {
  const search = `${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`;
  const latest = async () => (await (await page.request.get(search)).json()).messages[0]?.ID;
  const before = await latest();
  await requestLink(page, email);
  await expect(page.getByText('로그인 링크를 보냈습니다')).toBeVisible();
  await expect.poll(latest).not.toBe(before);
  const mail = await (await page.request.get(`${MAIL}/api/v1/message/${await latest()}`)).json();
  await page.goto(mail.HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'));
  await expect(page.getByRole('heading', { name: '홈' })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
}

test('로그인하지 않으면 로그인 화면으로 간다', async ({ page }) => {
  await page.goto('/settings/users');
  await expect(page).toHaveURL(/\/login$/);
});

test('초대되지 않은 이메일은 막힌다', async ({ page }) => {
  await requestLink(page, 'nobody@example.test');
  await expect(page.getByText('초대된 이메일인지 확인해 주세요')).toBeVisible();
});

test('직원은 관리자 화면을 볼 수 없고, 로그아웃할 수 있다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await expect(page.getByRole('button', { name: '설정' })).toHaveCount(0);
  for (const path of ['/settings/users', '/settings/audit']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: '접근 권한이 없습니다' })).toBeVisible();
  }
  await page.locator('header summary').click();
  await page.getByRole('button', { name: '로그아웃' }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
});

test('관리자가 초대하고, 역할을 바꾸고, 사용을 중지한다', async ({ page, browser }) => {
  const email = `e2e-${Date.now()}@example.test`;
  await login(page, 'admin@example.test');
  await page.goto('/settings/users');
  await page.getByLabel('이메일').fill(email);
  await page.getByRole('button', { name: '초대', exact: true }).click();
  await expect(page.getByText(`${email} 님을 초대했습니다`)).toBeVisible();
  await expect(page.getByRole('button', { name: `${email} 초대 취소` })).toBeVisible();

  const context = await browser.newContext({ baseURL: 'http://localhost:3000' });
  const guest = await context.newPage();
  await login(guest, email);

  await page.reload();
  await page.getByLabel(`${email} 역할`).selectOption('manager');
  await page.getByLabel(`${email} 상태`).selectOption('off');
  await page.getByRole('button', { name: `${email} 저장` }).click();
  await expect(page.getByRole('listitem').filter({ hasText: email }).getByText('저장했습니다')).toBeVisible();

  await guest.goto('/');
  await expect(guest.getByText('사용이 중지된 계정입니다')).toBeVisible();
  await context.close();

  await page.goto('/settings/audit');
  await expect(page.getByText('역할: 직원 → 부서담당').first()).toBeVisible();
});

for (const width of [360, 390, 1280]) {
  test(`${width}px에서 화면이 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    const fits = async (name: string) => {
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, `${name} 가로 넘침`).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/screens/${width}-${name}.png` });
    };
    await page.goto('/login');
    await fits('login');
    await login(page, 'admin@example.test');
    await fits('home');
    if (width < 1024) {
      await page.getByRole('button', { name: '메뉴 열기' }).click();
      await page.getByRole('button', { name: '안전보건관리' }).click();
      await fits('menu');
      await page.getByRole('link', { name: 'TBM' }).click();
    } else {
      await page.getByRole('button', { name: '사이드바 접기' }).click();
      await fits('collapsed');
      await page.getByRole('button', { name: '안전보건관리' }).click();
      await page.getByRole('link', { name: 'TBM' }).click();
    }
    await expect(page.getByRole('heading', { name: 'TBM' })).toBeVisible();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    for (const [path, title] of [['/settings/users', '사용자·권한'], ['/settings/audit', '변경 기록']]) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: title })).toBeVisible();
      await fits(path.split('/')[2]);
    }
  });
}
