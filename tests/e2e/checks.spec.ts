import { expect, test, type Page } from '@playwright/test';
import { PDFDocument, StandardFonts } from 'pdf-lib';
import { login } from './helpers';

const STAMP = Date.now().toString().slice(-6);
const LIFT = `가상 리프트 ${STAMP}`;
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/c-${name}.png` });
/** 지나온 화면이 숨은 채 남아 있어, 보이는 칸만 고른다. */
const field = (page: Page, name: string | RegExp, exact = false) => page.getByLabel(name, { exact }).filter({ visible: true });
async function pdf(text: string) {
  const file = await PDFDocument.create();
  file.addPage([595, 842]).drawText(text, { x: 60, y: 700, size: 14, font: await file.embedFont(StandardFonts.Helvetica) });
  return Buffer.from(await file.save());
}
test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'admin@example.test');
});

test('검사를 예정으로 넣고, 할 일에서 바로 결과를 적으면 통합현황에 한 줄로 나온다', async ({ page }) => {
  await page.goto('/checks');
  await page.getByRole('link', { name: '등록', exact: true }).first().click();
  // 항목을 바꾸면 그 메뉴와 칸으로 바뀐다
  await expect(page.getByRole('heading', { name: '정비장비 정도검사' })).toBeVisible();
  await field(page, '점검·검사 항목').selectOption({ label: '콤프레샤 압력용기 안전검사' });
  await expect(field(page, '설계압력(MPa)')).toBeVisible();
  await field(page, '점검·검사 항목').selectOption({ label: '소방시설 점검' });
  await expect(page).toHaveURL(/\/work\/fire-electric/);
  await expect(field(page, '점검 구분')).toBeVisible();
  await field(page, '점검·검사 항목').selectOption({ label: '리프트 정기점검' });
  await expect(field(page, '점검한 항목')).toHaveValue(/유압 누유/);
  await field(page, '점검할 리프트').fill(LIFT);
  await page.getByRole('button', { name: '예정으로 저장' }).filter({ visible: true }).click();
  await field(page, '검사 예정일').fill('2026-12-26');
  await field(page, '주기(개월)').fill('6');
  await page.getByRole('button', { name: '예정으로 저장' }).filter({ visible: true }).click();
  await expect(page.getByRole('heading', { name: LIFT })).toBeVisible();
  // 할 일에서 누르면 결과를 적는 칸이 바로 열린다
  await page.goto('/tasks');
  await page.getByRole('link', { name: LIFT }).first().click();
  await expect(field(page, '실시한 날')).toBeVisible();
  await expect(field(page, '점검할 리프트')).toHaveValue(LIFT);
  await field(page, '실시한 날').fill('2026-12-20');
  await expect(field(page, '다음 검사 예정일')).toHaveValue('2027-06-20');
  await page.locator('select[name=result]').filter({ visible: true }).selectOption('이상 없음');
  await page.getByRole('button', { name: '실시 기록 저장' }).filter({ visible: true }).click();
  await expect(page.getByText('증빙이 하나는 있어야 합니다')).toBeVisible();
  await field(page, '결과보고서·성적서 파일').setInputFiles({ name: '가상성적서.pdf', mimeType: 'application/pdf', buffer: await pdf('Report') });
  await page.getByRole('button', { name: '실시 기록 저장' }).filter({ visible: true }).click();
  await expect(page.getByText('체크해 주세요')).toBeVisible();
  await field(page, /직접 확인했습니다/).check();
  await shot(page, 'did');
  await page.getByRole('button', { name: '실시 기록 저장' }).filter({ visible: true }).click();
  await expect(page.getByText('2026년 12월 20일(일) 완료')).toBeVisible();
  await expect(page.getByTitle('가상성적서.pdf 보기')).toBeVisible();
  await page.waitForTimeout(800);
  await shot(page, 'detail');
  await page.goto('/checks');
  const row = page.getByRole('row').filter({ hasText: LIFT });
  await expect(row).toHaveCount(1);
  for (const text of ['2026-12-26', '2026-12-20', '이상 없음', '파일 1개', '2027-06-20', /D-\d+/]) await expect(row).toContainText(text);
  await shot(page, 'board');
  // 다음 차례는 결과만 비고 나머지는 그대로다
  await row.getByRole('link', { name: '실시 기록' }).click();
  await expect(field(page, '점검한 항목')).toHaveValue(/유압 누유/);
  await expect(field(page, '주기(개월)')).toHaveValue('6');
  await expect(page.locator('select[name=result]').filter({ visible: true })).toHaveValue('');
  // 새로 등록할 때도 지난 내용을 이어받는다
  await page.goto('/work/inspections?new&check=lift');
  await expect(field(page, '주기(개월)')).toHaveValue('6');
  await page.goto('/print/checks');
  await expect(page.getByRole('cell', { name: LIFT })).toBeVisible();
  await page.getByRole('link', { name: '가로로 바꾸기' }).click();
  await expect(page.getByRole('link', { name: '세로로 바꾸기' })).toBeVisible();
});

test('작업환경측정은 처음부터 채워져 있고, 건강진단은 화면에서 바로 켜서 쓴다', async ({ page }) => {
  await page.goto('/work/work-environment?new');
  await expect(field(page, '측정할 작업과 유해인자')).toHaveValue(/판금: 용접흄[\s\S]*도장·샌딩/);
  await expect(field(page, '측정 기관')).toHaveValue('라움보건환경 주식회사');
  await page.goto('/work/health-checks');
  const grant = page.getByRole('button', { name: '내가 볼 수 있게 하기' });
  await expect(grant.or(page.getByRole('link', { name: '배치전건강진단' })).first()).toBeVisible();
  if (await grant.isVisible()) await grant.click();
  await page.locator('main').getByRole('link', { name: '특수건강진단', exact: true }).filter({ visible: true }).click();
  await expect(field(page, '대상 작업과 유해인자')).toHaveValue(/용접흄/);
  await shot(page, 'health');
  await page.goto('/settings/users#health_check');
  const area = page.getByRole('region', { name: '건강진단을 볼 수 있는 사람' });
  await area.getByRole('listitem').filter({ hasText: 'admin@example.test' }).getByRole('button', { name: '권한 거두기' }).click();
  await expect(area.getByText('볼 수 없음').first()).toBeVisible();
  await page.goto('/checks');
  await expect(page.getByRole('row').filter({ hasText: '특수건강진단' })).toContainText('지정받은 사람만');
});

test('자격인력을 등록하면 신고 기한이 나오고, 퇴사하면 해임 신고와 부족 인원을 알려준다', async ({ page }) => {
  const name = `가상정비${STAMP}`;
  await page.goto('/hr/employees?mode=new');
  await field(page, '이름').fill(name);
  await field(page, '입사일').fill('2020-01-02');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  const person = page.url();
  await page.goto('/area/license');
  await page.getByRole('link', { name: '자격인력 등록' }).click();
  await field(page, '직원', false).first().selectOption({ label: name });
  await field(page, '구분').selectOption('정비책임자');
  await field(page, '자격증', false).first().selectOption('자동차정비산업기사');
  await field(page, '선임한 날(정비책임자)').fill('2026-12-20');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  const record = page.url();
  await page.getByText('파일 올리기 (필요할 때만)').click();
  await field(page, 'PDF나 사진 (20MB까지)').setInputFiles({ name: '자격증.pdf', mimeType: 'application/pdf', buffer: await pdf('License') });
  await field(page, /직접 확인했습니다/).check();
  await page.getByRole('button', { name: '올리기', exact: true }).click();
  await expect(page.getByTitle('자격증.pdf 보기')).toBeVisible();
  await page.goto('/area/license');
  const row = page.getByRole('listitem').filter({ hasText: name });
  await expect(row).toContainText('선임 신고 필요');
  await expect(row.getByRole('link', { name: '자격증', exact: true })).toBeVisible();
  await shot(page, 'license');
  await page.goto('/tasks');
  await page.getByRole('link', { name: `정비책임자 선임 신고 · ${name}` }).first().click();
  await expect(page.getByText('2027년 1월 9일(토)')).toBeVisible(); // 선임한 날부터 20일
  await page.goto(person);
  await page.getByRole('link', { name: /수정/ }).first().click();
  await field(page, '퇴직일').fill('2026-12-22');
  await page.getByRole('button', { name: '저장' }).first().click();
  await page.goto('/tasks');
  await expect(page.getByRole('link', { name: `정비책임자 해임 신고 · ${name}` }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: /정비 자격인력 \d명 모자람/ }).first()).toBeVisible();
  await page.goto('/area/license');
  await field(page, '필요한 자격인력').fill('3');
  await page.getByRole('button', { name: '바꾸기' }).click();
  await expect(page.getByText('바꿨습니다')).toBeVisible();
  await field(page, '필요한 자격인력').fill('2');
  await page.getByRole('button', { name: '바꾸기' }).click();
  await expect(field(page, '필요한 자격인력')).toHaveValue('2');
  await page.goto(record);
  await page.getByRole('button', { name: '삭제' }).first().click();
  await expect(page).toHaveURL(/\/work\/technicians$/);
});

test('MSDS 파일은 이름으로 제품을 찾아 한꺼번에 올린다', async ({ page }) => {
  await page.goto('/work/msds');
  await expect(page.getByText(/제품 \d+종/)).toBeVisible();
  await page.getByLabel('MSDS 파일 여러 개 올리기').setInputFiles([
    { name: 'N_Autoclear_HyPerform_HS_Fast_MSDS.pdf', mimeType: 'application/pdf', buffer: await pdf('Fast') }, { name: `가상제품${STAMP}_MSDS.pdf`, mimeType: 'application/pdf', buffer: await pdf('New') }]);
  await expect(page.getByLabel('N_Autoclear_HyPerform_HS_Fast_MSDS.pdf의 제품').locator('option:checked')).toHaveText('Autoclear HyPerform HS Fast');
  await expect(page.getByLabel(`가상제품${STAMP}_MSDS.pdf의 제품`)).toHaveValue('new');
  await page.getByRole('button', { name: '2개 올리기' }).click();
  await expect(page.getByText('2개를 모두 올렸습니다')).toBeVisible({ timeout: 30_000 });
  await page.getByRole('link', { name: `가상제품${STAMP}` }).click();
  await expect(page.getByTitle(`가상제품${STAMP}_MSDS.pdf 보기`)).toBeVisible();
  await shot(page, 'msds');
  await page.getByRole('button', { name: '삭제' }).first().click();
  await expect(page.getByRole('link', { name: `가상제품${STAMP}` })).toHaveCount(0);
});

test('폴더 이름을 누르면 메인화면이 열리고, 넉넉한 창에서는 굴리지 않는다', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 650 });
  await page.goto('/dept/repair');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  for (const [name, path] of [['안전보건관리', '/area/safety'], ['환경관리', '/area/environment'], ['시설·설비·법정검사', '/area/facility'], ['정비업 인허가', '/area/license']]) {
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${path}$`));
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight - innerHeight)).toBeLessThanOrEqual(0);
  }
  await nav.getByRole('link', { name: '안전보건관리', exact: true }).click();
  await nav.getByRole('link', { name: '교육(담당자·직원)', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1, name: '교육 현황' })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  for (const path of ['/checks', '/area/safety', '/area/license', '/training', '/training?id=safety', '/training?id=safety&rec', '/training/files', '/work/msds', '/work/inspections?new&check=pressure']) {
    await page.goto(path);
    await expect(page.locator('main h1, main h2').filter({ visible: true }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
  }
});
