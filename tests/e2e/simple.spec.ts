import { expect, test } from '@playwright/test';
import { login } from './helpers';

// 이름·차량은 모두 가상이다.
const run = String(Date.now()).slice(-6);
const now = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const plus = (n: number) => new Date(Date.parse(now) + n * 86_400_000).toISOString().slice(0, 10);
const WEEK = '일월화수목금토';
const dayName = WEEK[new Date(`${now}T00:00:00Z`).getUTCDay()];
test.beforeEach(async ({ page }) => { page.on('dialog', (d) => d.accept()); await page.setViewportSize({ width: 1920, height: 950 }); await login(page, 'admin@example.test'); });

test('홈에서 날짜와 내용만 적어 넣고, 체크하면 끝나고, 나중에 목록에서 본다', async ({ page }) => {
  test.setTimeout(90_000);
  const card = page.getByRole('region', { name: '간단 할 일' }).filter({ visible: true });
  const add = async (text: string) => { await card.getByLabel('간단 할 일', { exact: true }).fill(text); await card.getByRole('button', { name: '넣기' }).click(); await expect(card.getByRole('link', { name: text })).toBeVisible(); };
  await add(`가상 확인 전화 ${run}`);
  // '○요일마다'라고 적으면 매주가 저절로 골라진다
  await card.getByLabel('간단 할 일', { exact: true }).fill(`${dayName}요일마다 가상 잔액 보고 ${run}`);
  await expect(card.getByLabel('반복')).toHaveValue('week');
  await expect(card.getByLabel('날짜')).toHaveValue(now);
  await card.getByRole('button', { name: '넣기' }).click();
  await expect(card.getByLabel('되풀이됨')).toHaveCount(1);
  await expect(card.getByLabel('반복')).toHaveValue('');
  // 주요 업무에는 되풀이하지 않는다
  await expect(page.getByRole('region', { name: '오늘의 주요 업무' }).getByText(run)).toHaveCount(0);

  const call = card.getByRole('checkbox', { name: `가상 확인 전화 ${run} 완료` });
  await call.check();
  await expect(call).toBeEnabled();
  await page.reload();
  await expect(call).toBeChecked(); // 오늘 끝낸 것은 줄을 그어 남긴다
  await call.uncheck();
  await expect(call).toBeEnabled();
  await page.reload();
  await expect(call).not.toBeChecked();
  await call.check();
  await expect(call).toBeEnabled();
  // 되풀이되는 일은 체크하면 다음 주 것이 나온다
  const report = card.getByRole('checkbox', { name: `${dayName}요일마다 가상 잔액 보고 ${run} 완료` });
  await report.first().check();
  await expect(report).toHaveCount(2);
  await expect(card.getByText(`${Number(plus(7).slice(5, 7))}.${Number(plus(7).slice(8))}`, { exact: false }).first()).toBeVisible();

  await card.getByRole('link', { name: '끝낸 것 보기' }).click();
  await expect(page.getByRole('region', { name: '끝낸 것' })).toBeVisible();
  await page.reload(); // 숨겨 둔 앞 화면(홈)을 걷어낸다
  const main = page.locator('main:visible');
  await expect(main.getByText(`가상 확인 전화 ${run}`)).toBeVisible();
  await main.getByLabel('끝낸 일 찾기').fill(`보고 ${run}`);
  await main.getByRole('button', { name: '찾기' }).click();
  await expect(main.getByText(`가상 확인 전화 ${run}`)).toHaveCount(0);
  await expect(main.getByText(`가상 잔액 보고 ${run}`)).toHaveCount(1);
  await main.getByRole('link', { name: /되풀이/ }).click();
  await main.getByRole('listitem').filter({ hasText: run }).getByRole('button', { name: '그만하기' }).click();
  await expect(main.getByRole('listitem').filter({ hasText: run })).toHaveCount(0);
  await page.goto('/tasks/simple');
  await expect(page.locator('main:visible').getByText(run)).toHaveCount(0);
  await page.goto('/tasks/simple?v=done');
  await expect(page.locator('main:visible').getByText(`가상 잔액 보고 ${run}`)).toBeVisible(); // 그만해도 기록은 남는다
});

test('법인차량: 한 일을 적고 다음 날짜를 잡으면 할 일에 나오고, 다음에 적으면 그 예정이 끝난다', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/work/vehicles?new');
  const form = page.locator('main:visible form').first();
  await form.getByLabel(/차종|차량 이름|이름/).first().fill(`가상차 ${run}`);
  await form.getByLabel('구분').selectOption('회사 차량');
  await form.getByLabel(/차량번호/).fill('12가 3456');
  await form.getByRole('button', { name: /저장|등록/ }).click();
  await expect(page).toHaveURL(/id=/);

  await page.goto('/work/vehicles/care');
  const main = page.locator('main:visible');
  await main.getByRole('link', { name: new RegExp(`가상차 ${run}`) }).click();
  const fill = async (type: string, on: string, next: string, more: Record<string, string> = {}) => {
    if (!(await main.locator('details').first().evaluate((d: HTMLDetailsElement) => d.open))) await main.getByText('내역 적기').click();
    await main.getByRole('radio', { name: type }).check({ force: true });
    await main.getByLabel('한 날').fill(on);
    await main.locator('input[name=next]').fill(next);
    for (const [k, v] of Object.entries(more)) await main.getByLabel(k).fill(v);
    await main.getByRole('button', { name: '저장' }).click();
  };
  const history = main.getByRole('region', { name: '관리 내역' });
  const plans = main.getByRole('region', { name: '다음 예정' });
  await fill('오일 교환', plus(-3), plus(20), { '금액(원)': '88,000', '주행거리(km)': '45,200', 업체: '가상정비' });
  await expect(history.getByRole('row')).toHaveCount(2);
  await expect(history).toContainText('45,200km');
  await expect(plans.getByRole('link')).toHaveCount(1);
  await fill('보험 가입·갱신', '', plus(25)); // 만기일만
  await expect(plans.getByRole('link')).toHaveCount(2);
  await expect(history.getByRole('row')).toHaveCount(2);
  await page.screenshot({ path: 'test-results/screens/c-care.png' });
  // 할 일에 하나씩만 나온다
  await page.goto('/tasks');
  for (const t of ['오일 교환', '자동차보험 갱신']) await expect(page.locator('main:visible').getByRole('link', { name: new RegExp(`${t} · 가상차 ${run}`) }).first()).toBeVisible();
  // 다음 오일 교환을 적으면 잡아 둔 예정이 끝난 것이 된다
  await page.goto('/work/vehicles/care');
  await main.getByRole('region', { name: '차량', exact: true }).getByRole('link', { name: new RegExp(`가상차 ${run}`) }).click();
  await expect(page).toHaveURL(/v=/);
  await page.reload();
  await fill('오일 교환', now, '', { '금액(원)': '90000' });
  await expect(history.getByRole('row')).toHaveCount(3);
  await expect(plans.getByRole('link')).toHaveCount(1);
  await fill('수리', now, plus(-1));
  await expect(main.getByRole('alert')).toContainText('뒤여야');
  for (const path of ['/', '/tasks/simple', '/work/vehicles/care']) {
    await page.setViewportSize({ width: 360, height: 740 });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
  }
});

test('회사 차 번호가 적힌 정비 영수증을 놓으면 그 차의 관리내역이 된다', async ({ page }) => {
  test.setTimeout(90_000);
  const main = page.locator('main:visible');
  await page.goto('/work/vehicles?new');
  await main.getByLabel(/차종|차량 이름|이름/).first().fill(`가상밴 ${run}`);
  await main.getByLabel('구분').selectOption('회사 차량');
  await main.getByLabel(/차량번호/).fill('77허 7777');
  await main.getByRole('button', { name: /저장|등록/ }).first().click();
  await expect(page).toHaveURL(/id=/);
  const paper = await page.context().newPage();
  await paper.setContent(`<h1>정비명세서</h1><p>차량번호 77허7777</p><p>엔진오일 교환</p><p>합계 66,000원</p><p>발행일 ${now}</p>`);
  const data = (await paper.pdf()).toString('base64');
  await paper.close();
  await page.goto('/');
  const transfer = await page.evaluateHandle((d) => { const t = new DataTransfer(); t.items.add(new File([Uint8Array.from(atob(d), (c) => c.charCodeAt(0))], 'scan.pdf', { type: 'application/pdf' })); return t; }, data);
  await page.getByRole('main').dispatchEvent('dragover', { dataTransfer: transfer });
  await page.getByRole('main').dispatchEvent('drop', { dataTransfer: transfer });
  const box = page.getByRole('dialog', { name: '서류 넣기' });
  const row = box.getByRole('listitem', { name: 'scan.pdf' });
  await expect(row.getByLabel('들어갈 목록')).toHaveValue('car-care', { timeout: 60_000 });
  await expect(row.getByLabel(/^차량/).locator('option:checked')).toContainText(`가상밴 ${run}`);
  await expect(row.getByLabel('구분')).toHaveValue('오일 교환');
  await page.screenshot({ path: 'test-results/screens/c-drop.png' });
  await box.getByRole('checkbox').last().check();
  await box.getByRole('button', { name: '1건 저장' }).click();
  await expect(row.getByText(/완료/).first()).toBeVisible();
  await page.goto('/work/vehicles/care');
  await main.getByRole('link', { name: new RegExp(`가상밴 ${run}`) }).first().click();
  const history = main.getByRole('region', { name: '관리 내역' });
  await expect(history).toContainText('66,000원');
  await expect(history.getByLabel('파일 있음')).toHaveCount(1);
});

test('원천세를 끝내면 다음 달 것이 한 번만 만들어지고, 관리자만 간단 할 일을 본다', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const quick = page.getByRole('region', { name: '빠른 업무등록' });
  await quick.getByLabel('업무 이름').fill('2031년 3월분 원천세 납부');
  await quick.getByRole('button', { name: '등록' }).click();
  await expect(page).toHaveURL(/\/work\/taxes\?id=/);
  const detail = page.getByLabel('상세').filter({ visible: true });
  await detail.getByRole('link', { name: '완료 처리' }).click();
  const form = page.locator('main:visible form').filter({ has: page.locator('[name=evidence]') });
  const finish = async () => { await form.getByRole('radio', { name: /직접 확인/ }).check(); await form.locator('[name=evidence_note]').fill('가상 확인'); await form.getByRole('button', { name: /완료/ }).click(); };
  await finish();
  await expect(detail.getByText('완료를 취소', { exact: false }).or(detail.getByRole('button', { name: '완료 취소' })).first()).toBeVisible();
  // 취소했다가 다시 끝내도 또 만들지 않는다
  await detail.getByRole('button', { name: '완료 취소' }).click();
  await detail.getByRole('link', { name: '완료 처리' }).click();
  await finish();
  await expect(detail.getByRole('button', { name: '완료 취소' })).toBeVisible();
  await page.goto('/tasks/simple');
  await page.goto('/work/taxes?q=2031');
  await expect(page.locator('main:visible').getByRole('link', { name: /2031년 4월분 원천세 납부/ })).toHaveCount(1);
  const other = await browser.newPage();
  await login(other, 'staff@example.test').catch(() => undefined);
  await other.goto('/tasks/simple');
  await expect(other.locator('main:visible')).not.toContainText('되풀이');
  await other.close();
});
