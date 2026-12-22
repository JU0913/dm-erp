import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

// 완료 기준(docs/PLAN.md §7)을 확인한다. 실제 번호와 섞이지 않게 2096년 발행일을 쓴다.
// 발행한 문서는 지울 수 없으므로 폐기 상태로 남는다. 법인정보는 테스트가 끝나면 취소한다.
const YEAR = 2096;
const OLD = '가상 옛상호';
const NEW = '가상 새상호';
// Next.js가 이전 화면을 숨긴 채 남겨 둘 수 있어, 보이는 미리보기만 고른다.
const paper = (page: Page) => page.locator('iframe:visible').contentFrame();

/** 미리보기가 그려진 뒤에 입력을 시작한다. */
async function openEditor(page: Page, template: string) {
  await page.goto(`/documents/new?template=${template}`);
  await expect(page.locator('iframe:visible')).toBeVisible();
}

async function addCompany(page: Page, date: string, name: string) {
  await page.goto('/corp/profile?new');
  await page.getByLabel('시행일').fill(date);
  for (const [label, value] of [['법인명 (필수)', name], ['대표자', '가상대표'], ['본점 주소', '가상시 가상로 1'], ['전화', '02-000-0000'], ['사업자등록번호', '1234567891'], ['법인등록번호', '1101110000000']]) {
    await page.getByLabel(label).fill(value);
  }
  await page.getByRole('button', { name: '등록' }).click();
  const replace = page.getByLabel('기존 기록을 취소하고 이 내용으로 대체');
  const done = page.getByRole('heading', { name: `${date}부터` });
  await expect(replace.or(done)).toBeVisible();
  if (await replace.isVisible()) {
    await replace.check();
    await page.getByRole('button', { name: '등록' }).click();
  }
  await expect(page.getByRole('link', { name: new RegExp(`${name}.*예정`) })).toBeVisible();
}

test.beforeEach(({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
});

test('완료 기준: 시행일별 상호, 사업장 주소, 발행 후 고정, PDF, 개정, 폐기', async ({ page }) => {
  test.setTimeout(180_000);
  await login(page, 'admin@example.test');
  await addCompany(page, `${YEAR}-01-01`, OLD);
  await addCompany(page, `${YEAR}-06-01`, NEW);

  // 1. 발행일을 시행일 전날과 당일로 바꾸면 상호가 달라진다
  await openEditor(page, 'employment_cert');
  await page.getByLabel('발행일').fill(`${YEAR}-06-01`);
  await expect(paper(page).locator('.company')).toHaveText(NEW);
  await page.getByLabel('발행일').fill(`${YEAR}-05-31`);
  await expect(paper(page).locator('.company')).toHaveText(OLD);
  await page.getByLabel('성명').fill('홍길동');
  await expect(paper(page).getByText('홍길동')).toBeVisible();
  await page.getByLabel('생년월일').fill('1990-01-02');
  await page.getByLabel('주소').fill('가상시 가상구');
  await page.getByLabel('취업일(입사일)').fill('2020-03-02');
  await page.getByLabel('용도').fill('가상 제출용');
  await page.getByRole('button', { name: '저장' }).click();

  // 2. 발행하면 번호가 붙고 PDF가 생긴다
  await page.getByRole('button', { name: '발행', exact: true }).click();
  const detail = page.getByLabel('상세');
  await expect(detail.getByRole('heading', { name: new RegExp(`^재직-${YEAR}-\\d{4}$`) })).toBeVisible({ timeout: 60_000 });
  const url = page.url();
  const id = new URL(url).searchParams.get('id');
  const number = await detail.getByRole('heading').first().innerText();
  await expect(page.getByRole('link', { name: 'PDF 열기 · 인쇄' })).toBeVisible();
  const pdf = await page.request.get(`/documents/${id}/pdf`);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  // 3. 상호를 바꿔도 발행한 문서는 그대로다
  await addCompany(page, `${YEAR}-01-01`, '가상 또바뀐상호');
  await page.goto(url);
  await expect(paper(page).locator('.company')).toHaveText(OLD);

  // 4. 개정본
  await page.getByRole('button', { name: '개정본 만들기' }).click();
  await expect(page.getByText(`${number}의 개정본입니다`)).toBeVisible();
  await page.getByLabel('용도').fill('가상 제출용 2');
  await page.getByRole('button', { name: '저장' }).click();
  await page.getByRole('button', { name: '발행', exact: true }).click();
  await expect(page.getByRole('heading', { name: `${number}-R1` })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('link', { name: `${number} (개정됨)` })).toBeVisible();
  await page.getByText('문서 폐기').click();
  await page.getByLabel('폐기 사유').fill('가상 테스트');
  await page.getByRole('button', { name: '폐기', exact: true }).click();
  await expect(detail.getByText('가상 테스트', { exact: true })).toBeVisible();

  await expect(paper(page).locator('body')).toHaveAttribute('data-stamp', '폐기');
  await expect(page.getByRole('link', { name: 'PDF 열기 · 인쇄' })).toHaveCount(0);
  await page.screenshot({ path: 'test-results/screens/void.png', fullPage: true });

  // 5. 공문에서 사업장을 바꾸면 주소가 바뀐다
  await openEditor(page, 'official_letter');
  await expect(paper(page).locator('footer')).toContainText('양재동');
  await page.getByLabel('사업장').selectOption({ label: '성수 사업장 (이전)' });
  await expect(paper(page).locator('footer')).toContainText('성수동');

  for (const date of [`${YEAR}-01-01`, `${YEAR}-06-01`]) {
    await page.goto('/corp/profile');
    await page.getByRole('link', { name: new RegExp(`${date}부터`) }).click();
    await page.getByRole('button', { name: '이 기록 취소' }).click();
    await expect(page.getByRole('link', { name: new RegExp(`${date}부터`) })).toHaveCount(0);
  }
});

test('빈 필수 항목이 있으면 발행 단추가 없고, 주민등록번호는 저장되지 않는다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await openEditor(page, 'confirmation');
  await page.getByLabel('제목').fill('가상 확인');
  await page.getByLabel('확인 내용').fill('900101-1234567');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('주민등록번호가 들어 있습니다')).toBeVisible();
  await expect(page.getByLabel('제목')).toHaveValue('가상 확인');
  await page.getByLabel('확인 내용').fill('');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText(/발행하려면 .*확인 내용/)).toBeVisible();
  await expect(page.getByRole('button', { name: '발행', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '삭제' }).click();
  await expect(page).toHaveURL(/\/documents$/);
});

test('주주명부: 줄을 더하면 합계와 지분율이 계산된다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await openEditor(page, 'shareholder_register');
  await page.getByLabel('1번 성명(명칭)').fill('가상 갑');
  await page.getByLabel('1번 주식 수').fill('6000');
  await page.getByRole('button', { name: '주주 추가' }).click();
  await page.getByLabel('2번 성명(명칭)').fill('가상 을');
  await page.getByLabel('2번 주식 수').fill('4000');
  await expect(paper(page).locator('tfoot')).toContainText('10,000');
  await expect(paper(page).locator('tbody').last()).toContainText('60%');
});

test('직원은 초안만 만들고, 관리자 전용 양식은 볼 수 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/documents/new');
  await expect(page.getByRole('link', { name: '재직증명서' })).toBeVisible();
  for (const name of ['주주명부', '위임장', '사용인감계']) await expect(page.getByRole('link', { name })).toHaveCount(0);
  await page.goto('/documents/new?template=shareholder_register');
  await expect(page.getByRole('heading', { name: '페이지를 찾을 수 없습니다' })).toBeVisible();
  await openEditor(page, 'confirmation');
  await page.getByLabel('제목').fill('가상 직원 초안');
  await page.getByLabel('확인 내용').fill('가상');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('발행은 관리자가 합니다')).toBeVisible();
  await expect(page.getByRole('button', { name: '발행', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: '삭제' }).click();
  await expect(page).toHaveURL(/\/documents$/);
});

for (const width of [360, 390]) {
  test(`${width}px에서 작성과 미리보기가 넘치지 않는다`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await login(page, 'admin@example.test');
    await page.goto('/documents/new?template=employment_cert');
    await page.getByLabel('성명').fill('홍길동');
    for (const name of ['write', 'preview']) {
      if (name === 'preview') await page.getByRole('button', { name: '미리보기' }).click();
      await expect(name === 'write' ? page.getByLabel('성명') : page.locator('iframe:visible')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      await page.screenshot({ path: `test-results/screens/${width}-doc-${name}.png` });
    }
  });
}
