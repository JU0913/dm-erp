import { expect, test, type Page } from '@playwright/test';

// NAS로 설치한 ERP만 검사한다: NAS_URL=https://주소:3443 NAS_FIRST=임시비밀번호 NAS_PASSWORD=새비밀번호 npx playwright test nas
const { NAS_URL, NAS_FIRST = '', NAS_PASSWORD = '' } = process.env;
test.skip(!NAS_URL, 'NAS로 설치한 ERP에서만 검사한다');
test.use({ baseURL: NAS_URL, ignoreHTTPSErrors: true });

async function enter(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('이메일').fill(email);
  await page.getByLabel('비밀번호').fill(password);
  await page.getByRole('button', { name: '로그인' }).click();
}
async function change(page: Page, from: string, to: string) {
  await page.getByLabel('지금 비밀번호').fill(from);
  await page.getByLabel('새 비밀번호', { exact: true }).fill(to);
  await page.getByLabel('새 비밀번호 한 번 더').fill(to);
  await page.getByRole('button', { name: '비밀번호 바꾸기' }).click();
}

test('임시 비밀번호는 바꿔야만 쓸 수 있고, 바꾼 뒤에는 새 비밀번호로만 들어간다', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveURL(/\/login$/);
  await enter(page, 'admin@example.test', 'wrong-Password-1');
  await expect(page.getByText('이메일이나 비밀번호가 맞지 않습니다.')).toBeVisible();
  await enter(page, 'admin@example.test', NAS_FIRST);
  await expect(page).toHaveURL(/\/password$/);
  await page.goto('/hr/employees');
  await expect(page).toHaveURL(/\/password$/);
  expect((await page.request.get('/api/alerts', { maxRedirects: 0 })).status()).toBe(307);
  await change(page, NAS_FIRST, 'short1A');
  await expect(page).toHaveURL(/\/password$/);
  await change(page, NAS_FIRST, 'onlylowercase123');
  await expect(page.getByRole('main').getByRole('alert')).toContainText('12자 이상');
  await change(page, NAS_FIRST, NAS_PASSWORD);
  await expect(page.getByRole('heading', { name: / 님, / })).toBeVisible();
  await page.context().clearCookies();
  await enter(page, 'admin@example.test', NAS_FIRST);
  await expect(page.getByText('이메일이나 비밀번호가 맞지 않습니다.')).toBeVisible();
  await enter(page, 'admin@example.test', NAS_PASSWORD);
  await expect(page.getByRole('heading', { name: / 님, / })).toBeVisible();
  await page.getByLabel(/^내 계정/).click();
  await expect(page.getByRole('link', { name: '비밀번호 바꾸기' })).toBeVisible();
});

test('관리자가 초대한 사람에게 임시 비밀번호를 주고, 받은 사람은 자기 권한만 쓴다', async ({ page }) => {
  const email = `nas-${Date.now()}@example.test`;
  await enter(page, 'admin@example.test', NAS_PASSWORD);
  await expect(page.getByRole('heading', { name: / 님, / })).toBeVisible();
  await page.goto('/settings/users');
  await page.getByLabel('이메일', { exact: true }).fill(email);
  await page.getByRole('button', { name: '초대', exact: true }).click();
  await expect(page.getByText('님을 초대했습니다')).toBeVisible();
  await page.getByLabel('비밀번호를 받을 사람').selectOption(email);
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: '임시 비밀번호 만들기' }).click();
  const given = (await page.getByText(/임시 비밀번호: /).textContent())!.match(/: (\S+) /)![1];
  await page.context().clearCookies();
  await enter(page, email, given);
  await expect(page).toHaveURL(/\/password$/);
  await change(page, given, 'Staff-New-Pass-77');
  await expect(page.getByRole('heading', { name: / 님, / })).toBeVisible();
  await page.goto('/settings/users');
  await expect(page.getByRole('heading', { name: '접근 권한이 없습니다' })).toBeVisible();
});

test('다섯 번 틀리면 잠시 막고, 가입과 메일 링크는 쓸 수 없다', async ({ page }) => {
  const email = `lock-${Date.now()}@example.test`;
  for (let i = 0; i < 5; i += 1) {
    await enter(page, email, `wrong-Password-${i}`);
    await expect(page.getByText('이메일이나 비밀번호가 맞지 않습니다.')).toBeVisible();
  }
  await enter(page, email, 'wrong-Password-9');
  await expect(page.getByText('잠시 막았습니다')).toBeVisible();
  // 데이터베이스와 로그인 서버의 주소는 밖에서 열리지 않는다.
  for (const path of ['/auth/v1/health', '/rest/v1/', '/storage/v1/status']) {
    const response = await page.request.get(path, { maxRedirects: 0 });
    expect([307, 308, 404]).toContain(response.status());
  }
});
