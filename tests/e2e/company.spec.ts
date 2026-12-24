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

test('정관을 올리면 바로 보이고, 새로 올려도 예전 것이 남는다', async ({ page }) => {
  await login(page, 'admin@example.test');
  const NOTE = `가상 정관 ${Date.now().toString().slice(-6)}`;
  const upload = async (buffer: Buffer, day: string, note: string, checked = true) => {
    await page.getByLabel('파일 (PDF').setInputFiles({ name: 'a.pdf', mimeType: 'application/pdf', buffer });
    await page.getByLabel('시행한 날').fill(day);
    await page.getByLabel('메모').fill(note);
    if (checked) await page.getByLabel(/직접 확인했습니다/).check(); // 파일을 바꾸면 다시 체크해야 한다
    await page.getByRole('button', { name: '올리기' }).click();
  };
  const PDF = Buffer.concat([Buffer.from('%PDF-1.4\n%%EOF\n'), Buffer.alloc(11 * 1024 * 1024)]); // 10MB가 넘어도 잘리지 않는다
  await page.goto('/corp/papers');
  await upload(Buffer.from('가상'), '2026-01-02', NOTE, false);
  await expect(page.getByText('체크해 주세요')).toBeVisible();
  await page.getByLabel(/직접 확인했습니다/).check();
  await page.getByRole('button', { name: '올리기' }).click();
  await expect(page.getByText('PDF나 사진')).toBeVisible();
  await upload(PDF, '2026-01-02', NOTE);
  await expect(page.getByTitle('정관 보기')).toBeVisible();
  const file = await page.request.get((await page.getByRole('link', { name: '크게 열기 · 인쇄' }).getAttribute('href'))!);
  expect([file.headers()['content-type'], (await file.body()).length]).toEqual(['application/pdf', PDF.length]);
  await upload(PNG, '2026-02-03', `${NOTE} 개정`);
  await expect(page.getByRole('img', { name: '정관' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/q1.png', fullPage: true });
  await page.getByRole('link', { name: `${NOTE}`, exact: false }).last().click();
  await expect(page.getByText('정관 (예전 것)')).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  for (let left = 2; left > 0; left -= 1) {
    const row = page.getByRole('listitem').filter({ hasText: NOTE });
    await row.first().getByRole('button', { name: '삭제' }).click();
    await expect(row).toHaveCount(left - 1);
  }
  const box = page.getByRole('combobox', { name: '전체 검색' });
  await box.fill('정관');
  await expect(page.getByRole('option').first()).toContainText('정관·법인서류');
});

test('직원은 법인서류를 볼 수 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/corp/papers');
  await expect(page.getByRole('button', { name: '올리기' })).toHaveCount(0);
  expect((await page.request.get('/corp/papers/00000000-0000-4000-8000-000000000001/file')).status()).toBe(404);
});
