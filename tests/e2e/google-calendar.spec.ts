import { createServer, type Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { fakeGoogle } from '../fake-google';
import { login } from './helpers';

// 서버를 ERP_CALENDAR_URL=http://127.0.0.1:4599/exec 로 켜야 한다(playwright.config.ts).
const google = fakeGoogle();
let server: Server;
let open = false;
test.beforeAll(async () => {
  server = createServer((request, response) => {
    // 진짜 구글처럼 답을 다른 주소로 넘겨서 준다.
    if (request.method === 'GET') { response.end(decodeURIComponent(request.url!.split('?')[1])); return; }
    let body = '';
    request.on('data', (chunk) => { body += chunk; }).on('end', () => {
      if (!open) { response.end('<html>로그인</html>'); return; }
      response.writeHead(302, { location: `/echo?${encodeURIComponent(google.post(body))}` }).end();
    });
  });
  await new Promise<void>((resolve) => { server.listen(4599, '127.0.0.1', resolve); });
});
test.afterAll(() => { server.close(); });

test('할 일을 구글 캘린더로 보낸다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  const title = `가상 캘린더 할 일 ${Date.now().toString().slice(-6)}`;
  const day = new Date(Date.now() + 40 * 86_400_000).toISOString().slice(0, 10);
  await page.goto('/tasks?new');
  await page.getByLabel('할 일 (필수)').fill(`${title} 010-1234-5678`);
  await page.getByLabel('마감일 (필수)').fill(day);
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await expect(page.getByRole('link', { name: title }).first()).toBeVisible();

  await page.goto('/tasks');
  await page.getByRole('link', { name: '구글 캘린더로 보내기' }).click();
  await expect(page.getByRole('heading', { name: '구글 캘린더로 보내기' })).toBeVisible();
  const list = page.getByRole('region', { name: '보낼 내용' });
  await expect(list.getByText(`${title} (번호)`)).toBeVisible();
  const guide = page.getByRole('region', { name: '처음 한 번만 하는 연결' });
  await expect(guide.getByLabel('구글에 붙여 넣을 코드')).toHaveValue(/function doPost/);
  await page.screenshot({ path: 'test-results/screens/google-calendar-guide.png', fullPage: true });

  const url = guide.getByLabel('웹 앱 주소');
  await url.fill('https://example.test/exec');
  await guide.getByRole('button', { name: '연결하기' }).click();
  await expect(guide.getByText('주소가 올바르지 않습니다')).toBeVisible();
  await url.fill(`https://script.google.com/macros/s/${'x'.repeat(40)}/exec`);
  await guide.getByRole('button', { name: '연결하기' }).click();
  await expect(guide.getByText("'모든 사용자'로 골랐는지")).toBeVisible();
  open = true;
  await guide.getByRole('button', { name: '연결하기' }).click();

  const send = page.getByRole('region', { name: '보내기', exact: true });
  await expect(send.getByText('아직 보낸 적이 없습니다.')).toBeVisible();
  expect(google.events()).toHaveLength(0);
  await send.getByRole('button', { name: /건 보내기$/ }).click();
  await expect(send.getByText(/새로 넣은 일정 \d+건/)).toBeVisible();
  await expect(send.getByText('마지막으로 보낸 때')).toBeVisible();
  expect(google.events().map((e) => e.title)).toContain(`${title} (번호)`);
  await send.getByRole('button', { name: /건 보내기$/ }).click();
  await expect(send.getByText('캘린더가 이미 최신입니다.')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/google-calendar.png', fullPage: true });

  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/screens/google-calendar-360.png', fullPage: true });
  await page.goto('/tasks');
  await expect(page.getByRole('link', { name: '구글 캘린더로 보내기' })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

  await page.goto('/tasks/calendar');
  await send.getByText('연결 지우기').first().click();
  await send.getByRole('button', { name: '연결 지우기' }).click();
  await expect(guide).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/screens/google-calendar-guide-360.png', fullPage: true });
});

test('직원 계정에는 보이지 않는다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/tasks/calendar');
  await expect(page.getByText('권한이 없습니다').first()).toBeVisible();
  await expect(page.getByText('보낼 내용')).toHaveCount(0);
});
