import { expect, test } from '@playwright/test';
import { login } from './helpers';

const STAMP = Date.now().toString().slice(-6);
const [FIELD, OFFICE] = [`가상현장${STAMP}`, `가상사무${STAMP}`];

test('대상을 나누고, 교육을 기록하면 이수로 세고, 교육일지로 이어진다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  for (const name of [FIELD, OFFICE]) {
    await page.goto('/hr/employees?mode=new');
    await page.getByLabel('이름').fill(name);
    await page.getByLabel('입사일').fill('2020-01-02');
    if (name === OFFICE) await page.getByLabel('근무 구분').selectOption('사무직');
    await page.getByRole('button', { name: '저장' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await expect(page.getByText('사무직', { exact: true })).toBeVisible();

  await page.goto('/training');
  await expect(page.getByText(/교육 구분이 비어 있습니다/)).toBeVisible();
  await page.getByRole('link', { name: '현장직·사무직 구분하기' }).click();
  const row = (name: string) => page.getByRole('group', { name });
  await expect(row(OFFICE).getByLabel('근무 구분')).toHaveValue('사무직'); // 직원 등록에서 넘어온 값
  await expect(row(FIELD).getByLabel('퇴직연금 가입')).toBeChecked();
  await row(FIELD).getByLabel('환경기술인 임명일').fill('2026-12-03');
  await page.getByRole('button', { name: '직원 구분 저장' }).click();
  await expect(page.getByText(`${FIELD} 님의 근무 구분을 골라 주세요`)).toBeVisible();
  await row(FIELD).getByLabel('근무 구분').selectOption('현장직');
  await row(FIELD).getByLabel('환경기술인 임명일').fill('');
  await page.getByRole('button', { name: '직원 구분 저장' }).click();
  await expect(page.getByText('1명의 구분을 저장했습니다')).toBeVisible();
  await expect(page.getByRole('navigation', { name: '주 메뉴' }).locator('[aria-current=page]')).toHaveText('교육대상·기준');
  await page.screenshot({ path: 'test-results/screens/t1.png' });

  // 1월 교육이 할 일에 나오고, 예정으로 적어 서명부를 만든다.
  await page.goto('/tasks?id=training%3Asafety%3A2027-01');
  await expect(page.getByRole('heading', { name: '2027년 1월 안전보건교육 하기' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/t2.png' });
  await page.getByRole('link', { name: '교육 기록하기' }).click();
  await expect(page.getByLabel('교육한 날')).toHaveValue(''); // 1월 일정이므로 오늘 날짜를 넣지 않는다
  await page.getByLabel('교육한 날').fill('2027-01-08');
  await expect(page.getByLabel('진행 상태')).toHaveValue('planned');
  await page.getByLabel('시작').fill('16:00');
  await page.getByLabel('끝', { exact: true }).fill('18:00');
  await expect(page.getByLabel(/^현장직 시간/)).toHaveValue('120');
  await page.getByRole('button', { name: '모두 빼기' }).click();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('참석한 사람을 한 명 이상')).toBeVisible();
  for (const name of [FIELD, OFFICE]) await page.getByRole('checkbox', { name }).check();
  await expect(page.getByLabel(`${FIELD} 받은 시간(분)`)).toHaveValue('120');
  await expect(page.getByLabel(`${OFFICE} 받은 시간(분)`)).toHaveValue('60');
  // 전체 시간을 바꾸면 참석자 시간도 함께 바뀐다.
  await page.getByLabel(`${FIELD} 받은 시간(분)`).fill('30');
  await page.getByLabel('끝', { exact: true }).fill('20:00');
  await expect(page.getByLabel(`${FIELD} 받은 시간(분)`)).toHaveValue('240');
  await page.getByLabel(/^사무직 시간/).fill('90');
  await expect(page.getByLabel(`${OFFICE} 받은 시간(분)`)).toHaveValue('90');
  await page.getByLabel('교육 내용').fill('리프트 안전 점검, 보호구 착용');
  await page.getByLabel('교육 방법').scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'test-results/screens/t3.png' });
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByRole('heading', { name: '근로자 정기 안전보건교육 (예정)' })).toBeVisible();
  await page.getByRole('link', { name: '교육일지·서명부 만들기' }).click();
  await expect(page.getByRole('heading', { name: '교육일지·참석자 서명부 작성' })).toBeVisible();
  const paper = page.locator('iframe:visible').contentFrame();
  await expect(paper.getByRole('heading', { name: '교육 참석자 서명부' })).toBeVisible();
  await expect(paper.getByRole('cell', { name: OFFICE })).toBeVisible();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/\/documents\?id=/);
  await page.screenshot({ path: 'test-results/screens/t4.png', fullPage: true });
  await page.getByRole('link', { name: '교육 기록으로 돌아가기' }).click();
  await expect(page.getByRole('link', { name: '작성 중인 교육일지 열기' })).toBeVisible();
  const planned = page.url();
  await page.goto('/tasks?id=training%3Asafety%3A2027-01');
  await expect(page.getByRole('link', { name: '2027년 1월 8일(금) 예정 교육 열기' })).toBeVisible();

  // 실시한 교육은 이수로 센다. 자료 배포는 인정되는 교육에서만 고를 수 있다.
  await page.goto('/training/sessions?new&course=harassment');
  await expect(page.getByLabel('교육 방법').getByRole('option', { name: '자료 배포' })).toBeDisabled();
  await page.goto('/training/sessions?new&course=disability');
  await expect(page.getByLabel('교육 방법').filter({ visible: true })).toHaveValue('자료 배포'); // 게시로 하기로 정한 교육
  await expect(page.getByLabel('게시한 날')).toBeVisible();
  await expect(page.getByLabel('강사(성명·직위)').filter({ visible: true })).toHaveCount(0);
  await page.getByRole('button', { name: '모두 빼기' }).click();
  await page.getByRole('checkbox', { name: FIELD }).check();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('교육 대상 1명')).toBeVisible();
  // 오늘 한 교육은 오늘이 든 해의 현황에서 센다.
  await page.getByRole('link', { name: '교육 현황에서 보기' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: FIELD }).filter({ hasText: '✓ 자료' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/y1.png' });
  await page.goto('/training?id=safety');
  await expect(page.getByRole('heading', { name: /2027년 상반기 · \d+명 중/ })).toBeVisible();
  await expect(page.getByRole('listitem').filter({ hasText: OFFICE }).first()).toContainText('0/6');
  await page.screenshot({ path: 'test-results/screens/t5.png', fullPage: true });

  // 이유를 적어야 건너뛸 수 있고, 취소하면 돌아온다.
  await page.goto('/tasks?id=training%3Asafety%3A2027-02');
  await page.getByRole('button', { name: '필요 없음으로 기록' }).click();
  await expect(page.getByText('필요 없는 이유를 메모에')).toBeVisible();
  await page.getByLabel('이유').fill('1월에 함께 함');
  await page.getByRole('button', { name: '필요 없음으로 기록' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.goto('/tasks?id=training%3Asafety%3A2027-02');
  await page.getByRole('button', { name: '처리 취소' }).click();
  await expect(page).toHaveURL(/\/tasks$/);

  for (const path of ['/training?id=safety', '/training/sessions?new', '/training/settings', planned]) {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto(path);
    await expect(page.locator('main h1, main h2').filter({ visible: true }).first()).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  }
  await page.goto('/training/sessions?new');
  await page.getByLabel('교육한 날').waitFor();
  await page.screenshot({ path: 'test-results/screens/t6.png' });
  await page.goto(planned);
  await page.getByRole('button', { name: '삭제' }).click();
  await expect(page).toHaveURL(/\/training\/sessions$/);
});

test('직원은 교육관리를 볼 수 없다', async ({ page }) => {
  await login(page, 'staff@example.test');
  for (const path of ['/training', '/training/plan', '/training/sessions', '/training/settings', '/training/files', '/print/training?course=safety', '/checks', '/print/checks', '/area/safety']) {
    await page.goto(path);
    await expect(page.getByText(/권한이 없/)).toBeVisible();
  }
});

test('연간 일정표를 보고 교육계획서를 만든다', async ({ page }) => {
  page.on('dialog', (dialog) => dialog.accept());
  const NAME = `가상환경${STAMP}`;
  await login(page, 'admin@example.test');
  await page.goto('/hr/employees?mode=new');
  await page.getByLabel('이름').fill(NAME);
  await page.getByLabel('입사일').fill('2020-01-02');
  await page.getByRole('button', { name: '저장' }).click();
  await expect(page.getByRole('heading', { name: NAME })).toBeVisible();
  await page.goto('/training/settings');
  const row = page.getByRole('group', { name: NAME });
  await row.getByLabel('근무 구분').selectOption('사무직');
  await row.getByLabel('환경기술인 임명일').fill('2026-12-03');
  await page.screenshot({ path: 'test-results/screens/p1.png' });
  await page.getByRole('button', { name: '직원 구분 저장' }).click();
  await expect(page.getByText('1명의 구분을 저장했습니다')).toBeVisible();

  // 임명장은 직원을 고르면 채워지고, 맡는 일이 미리 들어 있다.
  await page.goto('/documents/new?template=env_appointment');
  const letter = page.locator('iframe:visible').contentFrame();
  await page.getByLabel(/임명받는 사람/).fill(NAME);
  await page.getByRole('option', { name: new RegExp(NAME) }).click();
  await page.getByLabel(/담당 분야/).fill('대기');
  await page.getByLabel(/^임명일/).fill('2026-12-03');
  await expect(letter.getByText('위 사람을 2026년 12월 3일부터')).toBeVisible();
  await expect(letter.getByText('운영기록의 작성과 보존')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/a1.png', fullPage: true });
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/\/documents\?id=/);

  await page.goto('/training/plan?y=2027');
  const december = page.getByRole('region', { name: '12월', exact: true });
  await expect(december.getByRole('link', { name: new RegExp(NAME) })).toContainText('12월 2일까지');
  // 일정에서 정한 내용이 교육 기록과 교육일지에 그대로 들어간다.
  await page.getByRole('region', { name: '11월', exact: true }).getByRole('link', { name: /안전보건교육/ }).click();
  await page.getByLabel('교육할 날').fill('2027-11-12');
  await page.getByLabel('시작').fill('13:00');
  await page.getByLabel('끝', { exact: true }).fill('17:00');
  await page.getByLabel('장소', { exact: true }).fill('가상 회의실');
  await page.getByLabel('강사(성명·직위)').fill('가상강사 과장');
  await page.getByLabel('교육 내용').fill('가상 화재 예방');
  await page.getByLabel(/12월까지 남은 달에도/).check();
  await page.screenshot({ path: 'test-results/screens/s1.png', fullPage: true });
  await page.getByRole('button', { name: '일정 저장' }).click();
  await expect(page.getByText('11월부터 12월까지 저장했습니다')).toBeVisible();
  await expect(page.getByRole('region', { name: '11월', exact: true })).toContainText('현장직 4시간, 사무직 2시간');
  await expect(december).toContainText('현장직 4시간, 사무직 2시간');
  await page.goto('/documents/new?template=training_log');
  await expect(page.getByRole('heading', { name: '어떤 교육의 일지를 만들까요?' })).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/s2.png', fullPage: true });
  await page.goto('/training/plan?y=2027');
  await page.getByRole('region', { name: '11월', exact: true }).getByRole('link', { name: /안전보건교육/ }).click();
  await page.getByRole('link', { name: '교육 기록하기' }).click();
  for (const [name, value] of [['교육한 날', '2027-11-12'], ['시작', '13:00'], ['장소', '가상 회의실'], ['강사(성명·직위)', '가상강사 과장'], ['교육 내용', '가상 화재 예방']]) await expect(page.getByLabel(name, { exact: name === '장소' }).filter({ visible: true })).toHaveValue(value);
  await expect(page.getByLabel(`${NAME} 받은 시간(분)`)).toHaveValue('120');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await page.getByRole('link', { name: '교육일지·서명부 만들기' }).click();
  await expect(page.locator('iframe:visible').contentFrame().getByText('가상 화재 예방')).toBeVisible();
  await page.goBack();
  await page.getByRole('button', { name: '삭제' }).click();
  await expect(page).toHaveURL(/\/training\/sessions$/);
  await page.goto('/training/plan?y=2027');
  await expect(page.getByRole('region', { name: '6월', exact: true })).toContainText('성희롱 예방교육');
  await page.screenshot({ path: 'test-results/screens/p2.png', fullPage: true });
  await page.getByRole('link', { name: '연간 교육계획서 만들기' }).click();
  await expect(page.getByRole('heading', { name: '연간 교육계획서 작성' })).toBeVisible();
  await expect(page.locator('iframe:visible').contentFrame().getByRole('cell', { name: '환경기술인 교육' }).first()).toBeVisible();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/\/documents\?id=/);
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/training/plan?y=2027');
  await expect(december).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test('무재해 감면은 해가 끝난 뒤의 증빙이 있어야 켤 수 있고, 관리감독자 교육의 수칙이 보인다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/training/settings');
  const year = new Date(Date.now() + 9 * 3_600_000).getUTCFullYear();
  await page.getByText(`${year}년 교육`, { exact: true }).click();
  const none = page.getByLabel(new RegExp(`${year - 1}년 1월부터 12월까지 산재가`));
  const form = page.locator('form').filter({ has: none });
  const save = form.getByRole('button', { name: '저장' });
  await form.getByLabel('증빙 보관 위치').fill('');
  await form.getByLabel('산재 현황을 조회한 날').fill('');
  await none.check();
  await save.click();
  await expect(page.getByText('증빙 보관 위치를 적은 뒤에 켤 수 있습니다')).toBeVisible();
  await form.getByLabel('증빙 보관 위치').fill('가상 교육 기록철');
  await form.getByLabel('산재 현황을 조회한 날').fill(`${year - 1}-12-31`);
  await save.click();
  await expect(page.getByText(`${year - 1}년이 끝나기 전의 조회 결과`)).toBeVisible();
  await form.getByLabel('산재 현황을 조회한 날').fill(`${year}-01-02`);
  await page.screenshot({ path: 'test-results/screens/e1.png' });
  await save.click();
  await expect(page.getByText(`${year}년 정기 안전보건교육 시간을 절반으로 줄였습니다`)).toBeVisible();
  await page.goto(`/training?y=${year}&id=supervisor`);
  await expect(page.getByText('해마다 8시간 (전년도 무재해로 절반)')).toBeVisible();
  await page.getByText(/지켜야 할 점 \d가지/).click();
  await expect(page.getByText('전부 온라인으로 들을 수 없습니다')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/r1.png', fullPage: true });
  await page.goto('/training/settings');
  await page.getByText(`${year}년 교육`, { exact: true }).click();
  await none.uncheck();
  await save.click();
  await expect(page.getByText(`${year}년은 원래 시간대로 셉니다`)).toBeVisible();
  for (const [path, text] of [['/hr/employees', '지켜야 할 점 6가지'], ['/hr/leave?y=2027&m=1', '지켜야 할 점 5가지'], ['/corp/profile', '지켜야 할 점 4가지']]) {
    await page.goto(path);
    await page.getByText(text).click();
    await expect(page.getByText('확인. 법은 바뀔 수 있으니')).toBeVisible();
  }
  await page.screenshot({ path: 'test-results/screens/r2.png' });
});
