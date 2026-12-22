import { expect, test } from '@playwright/test';
import { login } from './helpers';

// 만든 기록은 화면에서 취소하거나 되돌려서, 실제로 쓰는 로컬 데이터에 영향을 남기지 않는다.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

test.beforeEach(({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
});

test('법인정보: 등록, 오류, 같은 날짜 대체, 취소', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/corp/profile');
  await page.getByRole('link', { name: '변경 등록' }).click();
  await page.getByLabel('시행일').fill('2099-01-01');
  await page.getByLabel('법인명 (필수)').fill('가상 상호 1');
  await page.getByLabel('사업자등록번호').fill('1234567890');
  await page.getByRole('button', { name: '등록' }).click();
  await expect(page.getByText('사업자등록번호가 올바르지 않습니다')).toBeVisible();
  await expect(page.getByLabel('법인명 (필수)')).toHaveValue('가상 상호 1'); // 입력이 남아 있다

  await page.getByLabel('사업자등록번호').fill('1234567891');
  await page.getByRole('button', { name: '등록' }).click();
  await expect(page.getByRole('heading', { name: '2099-01-01부터' })).toBeVisible();
  await expect(page.getByLabel('상세').getByText('123-45-67891')).toBeVisible();
  await expect(page.getByRole('link', { name: /가상 상호 1.*예정/ })).toBeVisible();

  await page.getByRole('link', { name: '변경 등록' }).click();
  await page.getByLabel('시행일').fill('2099-01-01');
  await page.getByLabel('법인명 (필수)').fill('가상 상호 2');
  await page.getByRole('button', { name: '등록' }).click();
  await page.getByLabel('기존 기록을 취소하고 이 내용으로 대체').check();
  await page.getByRole('button', { name: '등록' }).click();
  await expect(page.getByRole('link', { name: /가상 상호 2/ })).toBeVisible();
  await expect(page.getByRole('link', { name: /가상 상호 1/ })).toHaveCount(0);

  await page.getByRole('button', { name: '이 기록 취소' }).click();
  await expect(page.getByRole('link', { name: /가상 상호/ })).toHaveCount(0);
});

test('로고: 이미지가 아니면 막고, 올린 이미지를 보여준다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/corp/brand?new');
  await page.getByLabel('시행일').fill('2099-01-01');
  await page.getByLabel('로고 이미지').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: Buffer.from('<svg/>') });
  await page.getByRole('button', { name: '등록' }).click();
  await expect(page.getByText('PNG, JPG, WebP 이미지만')).toBeVisible();
  await page.getByLabel('로고 이미지').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: PNG });
  await page.getByLabel('직인 이미지').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: PNG });
  await page.getByRole('button', { name: '등록' }).click();
  for (const name of ['로고', '직인']) {
    const image = page.getByLabel('상세').getByRole('img', { name });
    await expect(image).toBeVisible();
    await expect.poll(() => image.evaluate((el: HTMLImageElement) => el.naturalWidth)).toBe(1);
  }
  await page.getByRole('button', { name: '이 기록 취소' }).click();
  await expect(page.getByRole('link', { name: /2099-01-01/ })).toHaveCount(0);
});

test('계좌: 등록, 종료, 취소', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/corp/bank-accounts?new');
  await page.getByLabel('시행일').fill('2020-01-01');
  await page.getByLabel('용도').fill('가상 용도');
  await page.getByLabel('은행').fill('가상은행');
  await page.getByLabel('계좌번호').fill('000-000-000000');
  await page.getByLabel('예금주').fill('가상');
  await page.getByRole('button', { name: '등록' }).click();
  await expect(page.getByRole('link', { name: /가상은행.*현재/ })).toBeVisible();
  await page.getByLabel('사용 종료일').fill('2020-12-31');
  await page.getByRole('button', { name: '종료일 저장' }).click();
  await page.getByRole('link', { name: /가상은행.*지난/ }).click();
  await page.getByRole('button', { name: '잘못 등록한 기록 취소' }).click();
  await expect(page.getByRole('link', { name: /가상은행/ })).toHaveCount(0);
});

test('사업장: 수정하면 바로 반영된다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/business/sites');
  await page.getByRole('link', { name: /방배 신축장/ }).click();
  await page.getByRole('link', { name: '수정', exact: true }).click();
  const note = page.getByLabel('메모');
  const original = await note.inputValue();
  for (const value of ['가상 메모', original]) {
    await note.fill(value);
    await page.getByRole('button', { name: '저장' }).click();
    await expect(page.getByRole('link', { name: '수정', exact: true })).toBeVisible();
    if (value) await expect(page.getByLabel('상세').getByText(value)).toBeVisible();
    await page.getByRole('link', { name: '수정', exact: true }).click();
    await expect(note).toHaveValue(value);
  }
});

test('직원은 보기만 하고, 계좌와 로고 관리는 볼 수 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/corp/profile?new');
  await expect(page.getByRole('heading', { name: '현재 유효한 정보' })).toBeVisible();
  await expect(page.getByRole('link', { name: '변경 등록' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: '등록' })).toHaveCount(0);
  for (const path of ['/corp/bank-accounts', '/corp/brand']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: '접근 권한이 없습니다' })).toBeVisible();
  }
});
