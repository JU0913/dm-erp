import { expect, test } from '@playwright/test';
import { login } from './helpers';

const day = (n: number) => new Date(Date.now() + 9 * 3_600_000 + n * 86_400_000).toISOString().slice(0, 10);
test('퇴사를 등록하면 확인 목록과 할 일이 생기고, 체크하면 사라진다', async ({ page }) => {
  const name = `가상퇴사${String(Date.now()).slice(-6)}`;
  page.on('dialog', (d) => d.accept());
  await login(page, 'admin@example.test');
  await page.goto('/settings/users');
  const grant = page.getByRole('region', { name: '근로계약서·사직서를 볼 수 있는 사람' }).getByRole('listitem').filter({ hasText: 'admin@example.test' });
  await grant.waitFor();
  if (await grant.getByRole('button', { name: '볼 수 있게 하기' }).isVisible()) await grant.getByRole('button', { name: '볼 수 있게 하기' }).click();
  await expect(grant).toContainText('볼 수 있음');
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름').fill(name);
  await page.getByLabel('입사일').fill('2024-03-04');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await page.getByRole('navigation', { name: '직원 정보' }).getByRole('link', { name: '입퇴사' }).click();
  await expect(page.getByRole('region', { name: '퇴사 처리' })).toHaveCount(0);
  await page.getByRole('link', { name: '퇴사·사직서 등록' }).click();
  await page.getByLabel('퇴사 구분').selectOption('본인 사정');
  await page.getByLabel(/마지막 근무일/).fill(day(1));
  await page.getByRole('button', { name: '저장' }).click();

  const box = page.getByRole('region', { name: '퇴사 처리' });
  await expect(box.getByText('3개 남음')).toBeVisible();
  const url = page.url();
  await page.goto('/tasks');
  for (const title of ['사직서 받기', '4대보험 상실신고', '남은 급여와 퇴직금 주기']) await expect(page.getByRole('main').getByRole('link', { name: new RegExp(`${title} · ${name}`) }).first()).toBeVisible();
  await page.goto('/hr/papers');
  await expect(page.getByRole('region', { name: '남은 입사·퇴사 처리' })).toContainText(name);
  await page.screenshot({ path: 'test-results/screens/leaving-list.png' });

  // 사직서는 직원 정보로 채워지고, 적은 사유는 저장하지 않는다.
  await page.goto(url);
  const [letter] = await Promise.all([page.waitForEvent('popup'), page.getByRole('link', { name: '사직서 양식 인쇄' }).click()]);
  const sheet = letter.getByRole('article', { name: '사직서' });
  await expect(sheet.getByText(name)).toBeVisible();
  await expect(sheet).toContainText('2024.03.04');
  await expect(sheet).toContainText(day(1).replaceAll('-', '.'));
  await letter.getByLabel('사직 사유').fill('가상 개인 사정으로 사직합니다.');
  await expect(sheet).toContainText('가상 개인 사정으로 사직합니다.');
  await letter.screenshot({ path: 'test-results/screens/resignation.png', fullPage: true });
  const pdf = await letter.pdf({ path: 'test-results/screens/resignation.pdf', preferCSSPageSize: true, printBackground: true });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await letter.getByRole('combobox', { name: /직원/ }).selectOption('');
  await expect(sheet.getByText(name)).toHaveCount(0);
  await expect(sheet).not.toContainText('가상 개인 사정');
  await letter.close();

  // 사직서 받은 날을 적으면 저절로 체크된다.
  await page.goto(url);
  await page.getByRole('link', { name: '수정', exact: true }).last().click();
  await page.getByLabel('사직서 받은 날').fill(day(0));
  await page.getByRole('button', { name: '저장' }).click();
  await expect(box.getByText('2개 남음')).toBeVisible();
  await box.getByText('신고했으면 체크하기').click();
  await page.screenshot({ path: 'test-results/screens/leaving-steps.png', fullPage: true });
  await box.getByRole('button', { name: '신고함' }).click();
  await expect(box.getByText('1개 남음')).toBeVisible();
  await page.goto('/tasks');
  await expect(page.getByRole('main').getByRole('link', { name: new RegExp(`남은 급여와 퇴직금 주기 · ${name}`) }).first()).toBeVisible();
  await page.goto(url);
  await box.getByRole('button', { name: '취소' }).click();
  await expect(box.getByText('2개 남음')).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});
test('화면에 기록하면 사라지는 일도 필요 없음으로 적을 수 있다', async ({ page }) => {
  await login(page, 'admin@example.test');
  const y = Number(day(0).slice(0, 4)) + (day(0).slice(5, 7) === '12' ? 1 : 0);
  await page.goto(`/tasks?id=${encodeURIComponent(`posting:wage:${y}`)}`);
  await page.getByLabel('이유').fill('가상 이유');
  await page.getByRole('button', { name: '필요 없음으로 기록' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
});
