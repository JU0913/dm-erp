import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { login } from './helpers';

// 건물의 진짜 양식은 저장소에 넣지 않는다. 눈으로 볼 때만 PARKING_FORM에 그림 파일의 자리를 준다.
const FORM = process.env.PARKING_FORM ? readFileSync(process.env.PARKING_FORM)
  : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
const TAG = String(Date.now() % 9000 + 1000);
const no = (n: number) => `${10 + n}가${TAG}`;

test('차량을 넣고 고르면 건물 양식에 찍히고, 다음 달로 이어진다', async ({ page, context }) => {
  await login(page, 'admin@example.test');
  await page.goto('/work/vehicles');
  await page.getByRole('navigation', { name: / 탭$/ }).getByRole('link', { name: '주차증 신청서' }).click();
  await expect(page.getByRole('heading', { name: '주차증 신청서', level: 1 })).toBeVisible();
  const empty = page.getByRole('region', { name: '빈 양식' });
  await empty.getByLabel(/빈 양식/).setInputFiles({ name: '양식.png', mimeType: 'image/png', buffer: FORM });
  await empty.getByRole('button', { name: '양식 올리기' }).click();
  await expect(page.getByRole('region', { name: '미리보기' })).toBeVisible();

  const many = page.getByRole('region', { name: '여러 대 넣기' });
  await many.getByLabel(/한 줄에 한 대씩/).fill([
    `법인 | ${no(1)} | 홍가상 | B100호 | 가상세단 |`, `법인 | ${no(2)} | 홍가상 | B100호 | 가상왜건 |`, `법인 | ${no(3)} | | | 그랜저하이브리드프리미엄 |`,
    `직원 | ${no(4)} | 김가상 | B100-1 | 가상밴 | 010-1111-2222`, `직원 | ${no(5)} | 이가상 | B100-2 | |`,
  ].join('\n'));
  await many.getByRole('button', { name: '모두 넣기' }).click();
  await expect(many.getByText('5대를 넣었습니다.')).toBeVisible();

  const cars = page.getByRole('region', { name: '신청할 차량' });
  await expect(cars.getByRole('group', { name: /직원차 2대/ })).toBeVisible();
  for (const n of [1, 2, 3, 4, 5]) await cars.getByRole('checkbox', { name: no(n) }).check();
  await expect(cars.getByText('한 장에 4대씩 2장')).toBeVisible();
  const what = page.getByRole('region', { name: '신청서에 적을 내용' });
  await what.getByLabel('E-mail 주소').fill('virtual@example.test');
  await what.getByLabel('상호', { exact: true }).last().fill('가상공업사');
  await what.getByLabel('회사 전화번호').fill('000-0000');
  await what.getByLabel('휴대폰번호', { exact: true }).last().fill('010-0000-0000');
  await what.getByLabel('신청인 소속').fill('가상공업사');
  await what.getByLabel('신청인 성명').fill('홍 가 상');
  await what.getByLabel('신청 구분').selectOption('regular');
  await what.getByLabel('신청일').fill('2027-01-04');
  const preview = page.getByRole('region', { name: '미리보기' });
  await expect(preview.getByText(no(4))).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/parking.png', fullPage: true });

  const month = await page.getByRole('navigation', { name: '신청할 달' }).locator('strong').innerText();
  const [paper] = await Promise.all([context.waitForEvent('page'), preview.getByRole('button', { name: '저장하고 인쇄' }).click()]);
  await expect(paper).toHaveURL(/\/print\/parking\?m=/);
  const first = paper.getByRole('img', { name: '신청서 1장' });
  await expect(first.getByText('010-1111-2222')).toBeVisible();
  await expect(first.getByText('2027.')).toBeVisible();
  await expect(paper.getByRole('img', { name: '신청서 2장' }).getByText(no(5))).toBeVisible();
  // 글자가 칸을 넘지 않는다.
  expect(await paper.locator('.parking-sheet span').evaluateAll((list) => list.filter((s) => s.scrollWidth > s.clientWidth + 1).map((s) => s.textContent))).toEqual([]);
  const pdf = await paper.pdf({ preferCSSPageSize: true, path: 'test-results/screens/parking.pdf' });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(2);
  await paper.close();
  await expect(preview.getByText('신청서를 저장했습니다. 차량 5대입니다.')).toBeVisible();

  // 다음 달: 고른 차가 이어지고, 바꾸면 달라진 차를 알려준다. 저장한 달은 그대로 남는다.
  await page.getByRole('link', { name: '다음 달' }).click();
  await expect(page.getByText(`${month}에 신청한 차량을 그대로 골라 두었습니다`)).toBeVisible();
  const seen = page.getByRole('region', { name: '신청할 차량' }).filter({ visible: true });
  await expect(seen.getByText('같습니다')).toBeVisible();
  await seen.getByRole('checkbox', { name: no(5) }).uncheck();
  await expect(seen.getByText(`빠짐 ${no(5)}`)).toBeVisible();
  await page.getByRole('link', { name: '지난달' }).filter({ visible: true }).click();
  await expect(page.getByText('저장한 신청서입니다.').filter({ visible: true })).toBeVisible();
  await expect(seen.getByRole('checkbox', { name: no(5) })).toBeChecked();

  // 차량 고치기와 같은 번호 막기
  const row = seen.getByRole('listitem').filter({ hasText: no(5) });
  await row.getByRole('button', { name: '고치기' }).click();
  await row.getByRole('textbox', { name: '차종' }).fill('가상전기');
  await row.getByRole('button', { name: '저장' }).click();
  await expect(row.getByText('이가상 · B100-2 · 가상전기')).toBeVisible();
  const add = page.getByRole('region', { name: '차량 추가' }).filter({ visible: true });
  await add.getByLabel('차량번호').fill(no(5));
  await add.getByRole('button', { name: '차량 추가' }).click();
  await expect(add.getByText('이미 등록되어 있습니다')).toBeVisible();

  await page.setViewportSize({ width: 360, height: 740 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: 'test-results/screens/parking-360.png', fullPage: true });
});

test('직원에게는 막힌다', async ({ page }) => {
  await login(page, 'staff@example.test');
  for (const path of ['/work/vehicles/parking', '/print/parking?m=2027-01']) { await page.goto(path); await expect(page.getByText('권한이 없습니다').first()).toBeVisible(); }
});
