import { createServer, type Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { fakeGoogle } from '../fake-google';
import { login } from './helpers';

// 서버를 ERP_CALENDAR_URL=http://127.0.0.1:4599/exec 로 켜야 한다(playwright.config.ts).
const google = fakeGoogle();
let server: Server;
let open = false;
let old = true; // 가져오기가 없던 예전 코드
test.beforeAll(async () => {
  server = createServer((request, response) => {
    // 진짜 구글처럼 답을 다른 주소로 넘겨서 준다.
    if (request.method === 'GET') { response.end(decodeURIComponent(request.url!.split('?')[1])); return; }
    let body = '';
    request.on('data', (chunk) => { body += chunk; }).on('end', () => {
      if (!open) { response.end('<html>로그인</html>'); return; }
      const reply = old && JSON.parse(body).check ? '{"ok":true}' : google.post(body);
      response.writeHead(302, { location: `/echo?${encodeURIComponent(reply)}` }).end();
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
  await page.getByRole('link', { name: '구글 캘린더 연동' }).click();
  await expect(page.getByRole('heading', { name: '구글 캘린더 연동' })).toBeVisible();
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

  const send = page.getByRole('region', { name: '맞추기', exact: true });
  await expect(send.getByText('아직 보낸 적이 없습니다.')).toBeVisible();
  expect(google.events()).toHaveLength(0);
  await send.getByRole('button', { name: '지금 맞추기' }).click();
  await expect(send.getByText(/새로 넣은 일정 \d+건/)).toBeVisible();
  await expect(send.getByText('마지막으로 보낸 때')).toBeVisible();
  expect(google.events().map((e) => e.title)).toContain(`${title} (번호)`);

  // 예전 코드로 연결해 둔 사람은 코드를 바꾸라는 안내를 본다. 보내기는 그대로 된다.
  const pull = page.getByRole('region', { name: '가져오기 설정' });
  const upgrade = page.getByRole('region', { name: '구글 코드 바꾸기' });
  await expect(upgrade.getByLabel('구글에 붙여 넣을 코드')).toHaveValue(/VERSION = 2/);
  await page.screenshot({ path: 'test-results/screens/google-calendar-upgrade.png', fullPage: true });
  await pull.getByRole('button', { name: '저장하고 가져오기' }).click();
  await expect(pull.getByText('구글에는 아직 예전 코드가 있어')).toBeVisible();
  old = false;

  // 구글에 직접 적은 일정이 ERP 달력에 나온다. 빼기로 한 말은 오지 않는다.
  const local = (d: string, h = 0) => { const [y, m, n] = d.split('-').map(Number); return new Date(y, m - 1, n, h); };
  const next = new Date(Date.now() + 41 * 86_400_000).toISOString().slice(0, 10);
  const own = (name: string, h: number) => ({ title: name, start: local(day, h), end: local(day, h + 1), allDay: false, tags: {}, note: '', reminders: [] });
  google.mine.push(own('가상 구글 방문', 9), own('가상 숨길 모임', 11), own('[아이들] 가상 숙제', 20));
  google.events().push({ ...own('가상 회사 행사', 0), end: local(next), allDay: true });
  await expect(pull.getByLabel('내 기본 캘린더도 가져오기')).toBeChecked();
  await pull.getByLabel(/가져오지 않을 말/).fill('아이들');
  await pull.getByRole('button', { name: '저장하고 가져오기' }).click();
  await expect(upgrade).toHaveCount(0);
  const got = page.getByRole('region', { name: '가져온 일정' });
  await expect(got.getByText('가상 구글 방문')).toBeVisible();
  await expect(got.getByText('가상 회사 행사')).toBeVisible();
  await expect(got.getByText('가상 숙제')).toHaveCount(0);
  await got.getByRole('listitem').filter({ hasText: '가상 숨길 모임' }).getByRole('button', { name: '숨기기' }).click();
  await expect(got.getByText('가상 숨길 모임')).toHaveCount(0);
  await page.screenshot({ path: 'test-results/screens/google-calendar.png', fullPage: true });
  await page.goto(`/tasks?m=${day.slice(0, 7)}`);
  const grid = page.getByRole('region', { name: '달력' });
  await expect(grid.getByRole('link', { name: '가상 숨길 모임' })).toHaveCount(0);
  await grid.getByRole('link', { name: '09:00 가상 구글 방문' }).first().click();
  await expect(page.getByRole('link', { name: '구글 캘린더에서 고치기' })).toHaveAttribute('href', /calendar\.google\.com\/calendar\/u\/0\/r\/day\/20\d\d\/\d+\/\d+$/);
  await page.screenshot({ path: 'test-results/screens/google-calendar-tasks.png' });

  // 자동으로 켜면 단추를 누르지 않아도 오간다.
  await page.goto('/tasks/calendar');
  await send.getByRole('button', { name: '자동으로 맞추기 켜기' }).click();
  await expect(send.getByText('자동으로 맞추는 중')).toBeVisible();
  await page.goto('/tasks?new');
  await page.getByLabel('할 일 (필수)').fill(`자동 ${title}`);
  await page.getByLabel('마감일 (필수)').fill(day);
  await page.getByRole('button', { name: '추가', exact: true }).click();
  await expect(page.getByRole('link', { name: `자동 ${title}` }).first()).toBeVisible();
  await page.goto('/'); // 화면을 새로 열면 바로 맞춘다.
  await expect.poll(() => google.events().map((e) => e.title), { timeout: 20_000 }).toContain(`자동 ${title}`);
  await page.goto(`/?day=${day}&m=${day.slice(0, 7)}`);
  await expect(page.getByRole('link', { name: /09:00 가상 구글 방문/ }).filter({ visible: true }).first()).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/google-calendar-home.png' });
  await page.goto('/tasks/calendar');
  await send.getByRole('button', { name: '자동 끄기' }).click();
  await expect(send.getByText('자동 꺼짐')).toBeVisible();

  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/screens/google-calendar-360.png', fullPage: true });
  await page.goto('/tasks');
  await expect(page.getByRole('link', { name: '구글 캘린더 연동' })).toBeVisible();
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
  expect((await page.request.post('/api/calendar-sync')).status()).toBe(403);
});
