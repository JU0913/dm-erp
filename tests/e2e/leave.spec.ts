import { expect, test } from '@playwright/test';
import { login } from './helpers';

const stamp = Date.now().toString().slice(-6);
const NAME = `가상연차${stamp}`;

// 2098년만 쓴다. 다른 해의 기록을 건드리지 않는다.
test('조기퇴근을 배정하고, 칸을 바꾸면 남은 연차가 달라진다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  for (const [name, position] of [[NAME, ''], [`${NAME}대표`, '대표이사']]) {
    await page.goto('/hr/employees?mode=new');
    await page.getByLabel('이름').fill(name);
    await page.getByLabel('직위').fill(position);
    await page.getByLabel('입사일').fill('2096-06-01');
    await page.getByRole('button', { name: '저장' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }

  await page.goto('/hr/leave/settings?y=2098');
  const holiday = page.getByRole('listitem').filter({ hasText: '2098-01-01' });
  if (!(await holiday.count())) {
    await page.getByLabel('날짜').fill('2098-01-01');
    await page.getByLabel('이름').fill('신정');
    await page.getByRole('button', { name: '추가' }).click();
  }
  await expect(holiday).toBeVisible();

  await page.goto('/hr/leave?y=2098&m=1');
  await page.getByRole('button', { name: '이 달 조기퇴근 배정' }).click();
  await expect(page.getByText('건을 배정했습니다')).toBeVisible();
  const cell = (day: string) => page.getByRole('combobox', { name: `${NAME} ${day}`, exact: true });
  await expect(cell('2098-01-10')).toHaveValue('조'); // 1주차 금요일
  await expect(cell('2098-01-31')).toHaveValue(''); // 4주차 금요일은 정시퇴근
  await expect(cell('2098-01-01').locator('option')).toHaveText(['·', '휴']); // 공휴일과 주말에는 휴일근무만
  await cell('2098-01-04').selectOption('휴'); // 토요일
  await cell('2098-01-16').selectOption('지');
  await cell('2098-01-14').selectOption('연');
  await cell('2098-01-15').selectOption('반');
  const row = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: NAME, exact: true }) });
  await expect(row.getByRole('cell').last()).toHaveText('1.5');
  await expect(row).toContainText('지1 휴1');
  await page.reload();
  await expect(cell('2098-01-14')).toHaveValue('연');
  await page.screenshot({ path: 'test-results/screens/leave-month.png', fullPage: true });

  await page.goto('/hr/leave/balance?y=2098');
  await expect(page.getByRole('link', { name: `${NAME}대표` })).toContainText('대상 아님');
  await page.getByRole('link', { name: new RegExp(`^${NAME} `) }).click();
  await expect(page.getByLabel('정기 연차(일)')).toHaveValue('15');
  await page.getByRole('button', { name: '이대로 확정' }).click();
  await expect(page.getByRole('link', { name: new RegExp(`${NAME} .*15일 → 연말 13.5일`) })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/leave-balance.png', fullPage: true });
  await page.getByLabel('정기 연차(일)').fill('1');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('link', { name: new RegExp(`${NAME} .*0.5일 모자람`) })).toBeVisible();

  await page.setViewportSize({ width: 360, height: 800 });
  for (const path of ['/hr/leave?y=2098&m=1', '/hr/leave/balance?y=2098', '/hr/leave/settings?y=2098']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: '근태·연차·휴가', exact: true })).toBeVisible();
    await expect(page.getByText('불러오는 중')).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await page.screenshot({ path: `test-results/screens/leave-m-${path.split(/[/?]/)[3] ?? 'month'}.png` });
  }

  await page.goto('/settings/audit');
  await expect(page.getByText(`${NAME} 2098-01-14: 출근 → 연`)).toBeVisible();
});

test('직원은 배정하거나 기준을 바꿀 수 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/hr/leave?y=2098&m=1');
  await expect(page.getByText('연결된 직원 정보가 없습니다')).toBeVisible();
  await expect(page.getByRole('button', { name: '이 달 조기퇴근 배정' })).toHaveCount(0);
  await page.goto('/hr/leave/settings?y=2098');
  await expect(page.getByLabel('2098년 기준')).toHaveCount(0);
});

test('2026년 입사자는 쓴 월차를 적어야 촉구 대상이 정해진다', async ({ page }) => {
  test.skip(new Date().toISOString() >= '2026-12-25', '2026년 12월에만 열려 있는 촉구 기간을 쓴다');
  const WHO = `가상월차${stamp}`;
  await login(page, 'admin@example.test');
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름').fill(WHO);
  await page.getByLabel('입사일').fill('2026-03-16');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: WHO })).toBeVisible();

  await page.goto('/hr/leave/balance?y=2027');
  const person = page.getByRole('link', { name: new RegExp(`^${WHO}`) });
  await person.click();
  await page.getByRole('button', { name: '이대로 확정' }).click();
  await expect(page.getByText('들어 있지 않습니다')).toBeVisible();
  await expect(person).toContainText('입력 필요');
  await page.screenshot({ path: 'test-results/screens/c1.png', fullPage: true });

  await page.goto('/tasks');
  const task = page.getByRole('region', { name: '할 일 목록' }).getByRole('link', { name: `월차 1차 촉구서 · ${WHO}` });
  await expect(task).toContainText('2026년 4월~12월에 생긴 월차 9일 (쓴 일수 입력 필요)');
  await task.click();
  await page.getByRole('link', { name: '쓴 일수 입력하기' }).waitFor();
  await page.screenshot({ path: 'test-results/screens/c2.png', fullPage: true });
  await page.getByRole('link', { name: '쓴 일수 입력하기' }).click();
  await page.getByLabel('2026년에 쓴 월차(일)').fill('4');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('들어 있지 않습니다')).toHaveCount(0);
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/screens/c3.png' });
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/tasks');
  await expect(task).toContainText('중 안 쓴 5일');

  await page.goto('/hr/leave/balance?y=2027');
  await person.click();
  await page.getByLabel('2026년에 쓴 월차(일)').fill('9');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('(정기 12 + 월차 2)')).toBeVisible();
  await page.getByLabel('2026년에 쓴 월차(일)').fill('11');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('2일 (유급. 생긴 월차 9일보다 더 쉰 날')).toBeVisible();
  await expect(page.getByText('(정기 12 + 월차 2)')).toBeVisible();
  await page.goto('/tasks');
  await expect(page.getByText(/그 뒤의 할 일/)).toBeVisible();
  await expect(task).toHaveCount(0);
});

test('조기퇴근 차감 기준을 저장하면 완료 문구가 나온다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/hr/leave/settings?y=2098');
  for (const value of ['0.25', '0']) {
    await page.getByLabel('2098년 기준').selectOption(value);
    await page.getByRole('button', { name: '저장' }).click();
    await expect(page.getByText('다시 계산했습니다')).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('2098년 기준')).toHaveValue(value);
  }
});
