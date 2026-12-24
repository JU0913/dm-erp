import { expect, test, type Page } from '@playwright/test';
import writeExcelFile from 'write-excel-file/node';
import { login } from './helpers';

const stamp = Date.now().toString().slice(-6);
const NAME = `가상직원${stamp}`;
const xlsx = (rows: (string | Date)[][]) => writeExcelFile(rows.map((r) => r.map((value) => (value instanceof Date ? { value, format: 'yyyy-mm-dd' } : { value })))).toBuffer();

async function upload(page: Page, rows: (string | Date)[][]) {
  await page.getByLabel('엑셀 파일(.xlsx)').setInputFiles({ name: 'a.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: await xlsx(rows) });
  await page.getByRole('button', { name: '등록', exact: true }).click();
}

test.beforeEach(({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
});

test('엑셀로 등록하고, 이름을 고르면 재직증명서가 채워진다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/hr/employees?mode=import');
  const template = await page.request.get('/hr/employees/template');
  expect(template.headers()['content-type']).toContain('spreadsheetml');
  expect((await template.body()).subarray(0, 2).toString()).toBe('PK');

  await upload(page, [['이름', '입사일', '주민번호'], [NAME, '2020-01-01', '1']]);
  await expect(page.getByText('엑셀로 받지 않습니다')).toBeVisible();
  await upload(page, [['이름', '입사일'], [NAME, '2020-01-01'], ['가상오류', '모름']]);
  await expect(page.getByText('3번째 줄: 입사일 날짜를 확인해 주세요')).toBeVisible();
  await expect(page.getByRole('link', { name: NAME })).toHaveCount(0); // 한 명도 저장되지 않았다
  const header = ['이름', '부서', '직위', '담당업무', '입사일', '퇴직일', '생년월일', '주소', '연락처', '비고'];
  await upload(page, [header, [NAME, '판금부', '과장', '차체 수리', new Date('2020-03-02T00:00:00Z'), '', '1990.1.2', '가상시 가상로 7', '010-0000-0000', '가상 비고'],
    [`${NAME}퇴`, '도장부', '', '', '2019-01-01', '2025-06-30', '1980-01-01', '가상시', '', '']]);
  await expect(page.getByText('2명을 등록했습니다')).toBeVisible();

  await page.goto('/documents/new?template=employment_cert');
  await expect(page.locator('iframe:visible')).toBeVisible();
  const name = page.getByRole('combobox', { name: '성명' });
  await name.fill(NAME.slice(0, -1));
  await expect(page.getByRole('option', { name: `${NAME}퇴` })).toHaveCount(0); // 퇴직자는 재직증명서에 나오지 않는다
  await page.getByRole('option', { name: NAME }).click();
  await expect(name).toHaveValue(NAME);
  for (const [label, value] of [['생년월일', '1990-01-02'], ['주소', '가상시 가상로 7'], ['취업일(입사일)', '2020-03-02'], ['근무부서', '판금부'], ['담당업무', '차체 수리']]) {
    await expect(page.getByLabel(label)).toHaveValue(value);
  }
  await expect(page.locator('iframe:visible').contentFrame().getByText('가상시 가상로 7')).toBeVisible();

  await page.goto('/documents/new?template=retirement_cert');
  await expect(page.locator('iframe:visible')).toBeVisible();
  await page.getByRole('combobox', { name: '성명' }).fill(`${NAME}퇴`);
  await page.keyboard.press('Enter');
  await expect(page.getByLabel('퇴직일')).toHaveValue('2025-06-30');

  await page.goto('/documents/new?template=power_of_attorney');
  await expect(page.locator('iframe:visible')).toBeVisible();
  await page.getByRole('combobox', { name: '수임인(대리인) 성명' }).fill(NAME);
  await page.getByRole('option', { name: NAME }).click();
  await expect(page.getByLabel('위임인과의 관계')).toHaveValue('직원 (판금부 과장)');
});

test('급여와 계좌는 지정받아야 보이고, 이력이 남는다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름').fill(`${NAME}급`);
  await page.getByLabel('입사일').fill('2021-01-01');
  await page.getByLabel('비고').fill('900101-1234567');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('alert').filter({ hasText: '주민등록번호로 보이는 값' })).toBeVisible();
  await page.getByLabel('비고').fill('');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: `${NAME}급` })).toBeVisible();
  const url = page.url();
  const tab = (name: string) => page.getByRole('navigation', { name: '직원 정보' }).getByRole('link', { name }).click();
  await tab('급여');
  await expect(page.getByText('따로 지정받은 사람만')).toBeVisible();

  const people = (area: string) => page.getByRole('region', { name: area }).getByRole('listitem').filter({ hasText: 'admin@example.test' });
  await page.goto('/settings/users');
  for (const area of ['급여·계좌를 볼 수 있는 사람', '근로계약서·사직서를 볼 수 있는 사람']) {
    await people(area).waitFor();
    if (await people(area).getByRole('button', { name: '볼 수 있게 하기' }).isVisible()) await people(area).getByRole('button', { name: '볼 수 있게 하기' }).click();
    await expect(people(area)).toContainText('볼 수 있음');
  }

  await page.goto(`${url}&tab=pay`);
  for (const [date, amount] of [['2021-01-01', '3000000'], ['2099-01-01', '3500000']]) {
    await page.getByRole('link', { name: '급여 등록' }).click();
    await page.getByLabel('적용일').fill(date);
    await page.getByLabel('기본급(원)').fill(amount);
    await page.getByLabel('고정연장수당(원)').fill('200000');
    await page.getByRole('button', { name: '등록' }).click();
    await expect(page.getByText(`${date}부터`)).toBeVisible();
  }
  await expect(page.getByText('월 3,200,000원')).toBeVisible();
  await expect(page.getByText('월 3,700,000원')).toBeVisible();
  await page.getByRole('link', { name: '계좌 수정' }).click();
  await page.getByLabel('은행').fill('가상은행');
  await page.getByLabel('계좌번호').fill('000-000-000000');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('000-000-000000')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/h1.png' });

  await tab('퇴직금');
  await page.getByRole('link', { name: '퇴직금 수정' }).click();
  await page.getByLabel('중간정산 사유').fill('가상 사유');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('중간정산한 날을 입력해 주세요')).toBeVisible();
  await page.getByLabel('퇴직금 중간정산한 날').fill('2024-05-31');
  await page.getByLabel('퇴직할 때의 퇴직금 정산').selectOption('정산 완료');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('정산 완료일 때만')).toBeVisible();
  await page.getByLabel('퇴직할 때의 퇴직금 정산').selectOption('정산 전');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('가상 사유')).toBeVisible();
  await tab('급여');
  await expect(page.getByText('000-000-000000')).toBeVisible(); // 퇴직금을 고쳐도 계좌는 그대로다

  await tab('입퇴사');
  await page.getByRole('link', { name: '근로계약서 등록' }).click();
  await expect(page.getByLabel('계약 시작일')).toHaveValue('2021-01-01');
  await page.getByLabel('계약 종류').selectOption('계약직(기간 있음)');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('계약이 끝나는 날을 입력해 주세요')).toBeVisible();
  await page.getByLabel('계약 종류').selectOption('정규직(기간 없음)');
  await page.getByLabel('계약서 보관 위치').fill('가상 서류철');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('준 날이 비어 있습니다')).toBeVisible();
  await page.getByRole('link', { name: '퇴사·사직서 등록' }).click();
  await page.getByLabel('퇴사 구분').selectOption('본인 사정');
  await page.getByLabel('마지막 근무일(퇴직일)').fill('2026-01-31');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('퇴직 2026년 1월 31일')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/h2.png', fullPage: true });
  await tab('퇴직금');
  await expect(page.getByText('2026년 2월 14일(토)')).toBeVisible();

  // 새 직원은 근로계약서, 급여, 계좌를 한 번에 등록할 수 있다.
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름', { exact: false }).first().fill(`${NAME}한번`);
  await page.getByLabel('입사일').fill('2025-03-04');
  await page.getByText('근로계약서도 함께 등록').click();
  await page.getByLabel('직원에게 1부 준 날').fill('2025-03-04');
  await page.getByText('급여도 함께 등록').click();
  await page.getByLabel('기본급(원)').fill('2500000');
  await page.getByText('급여 계좌도 함께 등록').click();
  await page.getByLabel('계좌번호').fill('111-111-111111');
  await page.screenshot({ path: 'test-results/screens/h3.png', fullPage: true });
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByText('계약 종류를 골라 주세요')).toBeVisible();
  await page.getByLabel('계약 종류').selectOption('정규직(기간 없음)');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: `${NAME}한번` })).toBeVisible();
  await tab('급여');
  await expect(page.getByText('월 2,500,000원')).toBeVisible();
  await expect(page.getByText('111-111-111111')).toBeVisible();
  await page.setViewportSize({ width: 360, height: 800 });
  await tab('입퇴사');
  await expect(page.getByText('정규직(기간 없음)')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.setViewportSize({ width: 1280, height: 800 });

  await page.goto('/settings/users');
  await page.getByRole('region', { name: '급여·계좌를 볼 수 있는 사람' }).getByRole('listitem').filter({ hasText: 'admin@example.test · 볼 수 있음' }).getByRole('button', { name: '권한 거두기' }).click();
  await expect(page.getByRole('region', { name: '급여·계좌를 볼 수 있는 사람' }).getByText('admin@example.test · 볼 수 없음')).toBeVisible();
  await page.goto('/settings/audit');
  await expect(page.getByRole('heading', { name: '변경 기록' })).toBeVisible();
  await expect(page.getByText('직원 급여')).toHaveCount(0);
});

test('직원에게는 다른 직원이 보이지 않는다', async ({ page }) => {
  await login(page, 'staff@example.test');
  await page.goto('/hr/employees?mode=new');
  await expect(page.getByText('연결된 직원 정보가 없습니다')).toBeVisible();
  await expect(page.getByRole('link', { name: '직원 추가' })).toHaveCount(0);
  expect((await page.request.get('/hr/employees/template')).status()).toBe(403);
  await page.goto('/documents/new?template=employment_cert');
  await expect(page.locator('iframe:visible')).toBeVisible();
  await page.getByRole('combobox', { name: '성명' }).fill('가상');
  await expect(page.getByRole('listbox', { name: '직원' })).toHaveCount(0);
});
