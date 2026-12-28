import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

const RUN = Date.now().toString().slice(-5);
test.describe.configure({ mode: 'serial' });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=', 'base64');
const day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date(Date.now() + n * 86_400_000));
const shot = (page: Page, name: string) => page.screenshot({ path: `test-results/screens/v-${name}.png`, fullPage: true });
const seen = (page: Page) => page.locator('main').filter({ visible: true });

test.beforeEach(async ({ page }) => { await login(page, 'admin@example.test'); });

/** 이름표로 칸을 채워 기록 하나를 등록한다. */
async function add(page: Page, menu: string, values: Record<string, string>, picks: Record<string, string> = {}) {
  await page.goto(`/work/${menu}?new`);
  for (const [name, value] of Object.entries(values)) await seen(page).locator('input, textarea').and(seen(page).getByLabel(name)).first().fill(value);
  for (const [name, value] of Object.entries(picks)) await seen(page).locator('select').and(seen(page).getByLabel(name)).first().selectOption(value);
  await seen(page).getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/work/${menu}\\?id=`));
}
const staff = async (page: Page, name: string, department: string, position: string, hired: string) => {
  await page.goto('/hr/employees?mode=new');
  await seen(page).locator('input').and(seen(page).getByLabel('이름')).first().fill(name);
  await seen(page).locator('input').and(seen(page).getByLabel('부서')).first().fill(department);
  await seen(page).locator('input').and(seen(page).getByLabel('직위')).first().fill(position);
  await seen(page).locator('input').and(seen(page).getByLabel('입사일')).first().fill(hired);
  await seen(page).getByLabel('근무 구분').selectOption('현장직');
  await seen(page).getByRole('button', { name: '저장' }).click();
  await expect(page).toHaveURL(/id=/);
};

test('직원명부는 부서별로 나오고 인원을 센다', async ({ page }) => {
  await staff(page, `가상판금${RUN}`, '판금', '과장', '2020-03-02');
  await staff(page, `가상도장${RUN}`, '도장부', '부장', '2018-03-02');
  await staff(page, `가상막내${RUN}`, '도장부', '사원', '2025-03-02');
  await page.goto('/hr/employees');
  const counts = page.getByRole('list', { name: '인원', exact: true });
  for (const name of ['전체 직원', '대표', '임원', '영업부', '회계팀', '판금부', '도장부', '정비부']) await expect(counts.getByRole('link', { name: new RegExp(`^${name}`) })).toBeVisible();
  const paint = page.getByRole('region', { name: '도장부' }).getByRole('listitem');
  const names = await paint.allTextContents();
  expect(names.findIndex((n) => n.includes(`가상도장${RUN}`))).toBeLessThan(names.findIndex((n) => n.includes(`가상막내${RUN}`)));
  await shot(page, 'staff-dept');
  await counts.getByRole('link', { name: /^판금부/ }).click();
  await expect(page.getByRole('region', { name: '판금부' })).toContainText(`가상판금${RUN}`);
  await expect(page.getByRole('region', { name: '도장부' })).toHaveCount(0);
  await page.getByRole('link', { name: '직급 순' }).click();
  await expect(page.getByRole('region', { name: '직급 순' })).toContainText(`가상막내${RUN}`);
  await page.getByRole('region', { name: '직급 순' }).getByRole('link', { name: `가상판금${RUN}` }).click();
  await expect(page.getByRole('region', { name: '상세' }).getByRole('heading', { name: `가상판금${RUN}` })).toBeVisible();
  await shot(page, 'staff-rank');
  await page.goto('/hr/employees?mode=order');
  await page.getByRole('button', { name: '도장부 위로' }).click();
  await page.getByRole('button', { name: '순서 저장' }).click();
  await expect(page.getByText('순서를 바꿨습니다.')).toBeVisible();
  await page.goto('/hr/employees');
  await expect(counts.getByRole('link').filter({ hasText: /도장부|판금부/ }).first()).toContainText('도장부');
});

test('경영방침을 정하고 고치면 이전 방침이 남는다', async ({ page }) => {
  await page.goto('/safety/policy');
  await expect(page.getByText('2026년 12월 14일(월)에 대표이사가 서명한 방침입니다.')).toBeVisible();
  await expect(page.getByRole('article', { name: '경영방침' }).getByRole('listitem')).toHaveCount(8);
  await expect(page.getByRole('button', { name: '고친 글 보기' })).toBeDisabled(); // 시험 환경에는 AI 키가 없다
  await shot(page, 'policy-draft');
  await page.getByRole('button', { name: '이 방침으로 정하기' }).click();
  await expect(page.getByRole('heading', { name: '지금까지의 방침 1건' })).toBeVisible();
  await page.getByRole('button', { name: '직접 고치기' }).click();
  await page.getByLabel('2번 내용').fill('위험을 찾으면 담당자를 정해 고친다.');
  await page.getByRole('button', { name: '새 방침으로 저장' }).click();
  await expect(page.getByRole('heading', { name: '지금까지의 방침 2건' })).toBeVisible();
  await expect(page.getByRole('article', { name: '경영방침' })).toContainText('위험을 찾으면 담당자를 정해 고친다.');
  await shot(page, 'policy');
  await page.getByRole('region', { name: '지금까지의 방침' }).getByRole('button', { name: /보기/ }).click();
  await expect(page.getByRole('article', { name: '경영방침' })).not.toContainText('담당자를 정해 고친다.');
  await page.goto('/print/safety?doc=policy');
  await expect(page.getByRole('heading', { name: '안전보건 경영방침' })).toBeVisible();
  await shot(page, 'policy-print');
});

test('목표를 회사 자료로 채워 저장한다', async ({ page }) => {
  await page.goto('/safety/goals');
  await page.getByRole('link', { name: '우리 회사 자료로 자동 설정' }).click();
  const form = page.getByRole('form', { name: '목표 정하기' });
  await expect(form).toContainText('직원명부');
  await form.getByLabel('직원 의견 듣기', { exact: true }).check();
  await form.getByLabel('직원 의견 듣기 목표').fill('6');
  await form.getByRole('button', { name: '목표 더하기' }).click();
  await form.getByLabel('목표 이름').fill('안전표지 새로 붙이기');
  await form.getByLabel('목표 내용').fill('6월까지');
  await shot(page, 'goals-auto');
  await form.getByRole('button', { name: /^체크한 목표 \d+개 저장$/ }).click();
  const list = page.getByRole('list', { name: '목표' });
  await expect(list).toContainText('안전표지 새로 붙이기');
  await expect(list.getByRole('listitem').filter({ hasText: '직원 의견 듣기' })).toContainText('6번 이상');
  await expect(form).toHaveCount(0);
  await shot(page, 'goals');
});

test('조직도에서 담당자를 정하고 업무분장을 바꾼다', async ({ page }) => {
  await page.goto('/safety/org?mode=edit');
  await page.getByLabel('안전보건 실무담당자').selectOption({ label: `가상막내${RUN} 사원` });
  await page.getByLabel('도장부 관리감독자').selectOption({ label: `가상도장${RUN} 부장` });
  await page.getByLabel('도장부 맡은 일').fill('도장·환기 감독');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  const chart = page.getByRole('region', { name: '조직도' });
  await expect(chart).toContainText('도장부 관리감독자');
  await expect(chart).toContainText('도장·환기 감독');
  await expect(page.getByRole('region', { name: '업무분장' }).getByRole('row', { name: /위험성평가/ })).toContainText('책임');
  await shot(page, 'org');
  await page.goto('/print/safety?doc=org&o=l');
  await expect(page.getByText(`가상도장${RUN} 부장`)).toBeVisible();
  await shot(page, 'org-print');
});

test('TBM 한 주를 만들고 서명지를 올리면 확인 완료가 된다', async ({ page }) => {
  await page.goto(`/work/tbm?w=${day(-14)}`);
  page.on('dialog', (d) => d.accept());
  await page.getByRole('button', { name: /^빈 \d일 일지 만들기$/ }).click();
  const week = page.getByRole('region', { name: '주간 TBM' });
  await expect(week.getByText('확인 전').first()).toBeVisible();
  await shot(page, 'tbm');
  const print = await week.getByRole('link', { name: '주간 일지 출력' }).getAttribute('href');
  await week.getByText('서명한 주간 일지 올리기').click();
  await week.locator('input[type=file]').setInputFiles({ name: '서명지.png', mimeType: 'image/png', buffer: PNG });
  await week.getByRole('checkbox', { name: /주민등록번호가 없거나/ }).check();
  await week.getByRole('button', { name: '올리고 확인 완료로 바꾸기' }).click();
  await expect(week.getByText('확인 전')).toHaveCount(0);
  await expect(week.getByText('확인 완료').first()).toBeVisible();
  await page.goto(print!);
  await expect(page.getByRole('heading', { name: '주간 TBM 실시일지' })).toBeVisible();
  await shot(page, 'tbm-print');
});

test('TBM은 요일마다 다른 주제가 저절로 들어가고 찾은 위험이 위험성평가로 이어진다', async ({ page }) => {
  await page.goto('/work/tbm');
  await page.goto(`/work/tbm?w=${day(7)}`); // 다음 주는 언제 시험해도 다섯 날이 모두 앞날이다
  const week = page.getByRole('region', { name: '주간 TBM' });
  const meeting = page.getByRole('region', { name: '회의 내용' });
  await expect(week.getByText('리프트·중량물').or(week.getByText('용접·화재·전기')).first()).toBeVisible();
  await expect(meeting.getByRole('heading', { name: '당일 확인사항' })).toBeVisible();
  await shot(page, 'tbm-topics-week');
  await meeting.getByText('다른 주제로 바꾸기').click();
  await meeting.getByLabel('바꿀 주제').selectOption({ label: '잭과 안전 받침대' });
  await meeting.getByRole('button', { name: '이 주제로 바꾸기' }).click();
  await expect(meeting.getByRole('heading', { name: '잭과 안전 받침대' })).toBeVisible();
  await meeting.getByLabel('새로 찾은 위험·개선할 것').fill(`가상잭 기름 샘${RUN}`);
  await meeting.getByRole('button', { name: '회의 내용 저장' }).click();
  await meeting.getByRole('link', { name: '위험성평가에 올리기' }).click();
  await expect(seen(page).getByLabel('위험요인').first()).toHaveValue(`가상잭 기름 샘${RUN}`);
  await page.goto('/work/tbm-topics');
  await expect(page.getByRole('region', { name: '아차사고·개선' }).getByRole('link')).toHaveCount(8);
  await shot(page, 'tbm-topics');
});

test('세부추진계획을 저장하고 실적을 적는다', async ({ page }) => {
  await page.goto('/safety/goals/plan?y=2027');
  const table = page.getByRole('region', { name: '세부추진계획' });
  await expect(table.getByRole('row')).toHaveCount(24);
  await page.getByRole('button', { name: '2027년 계획으로 저장' }).click();
  await expect(page.getByText(/^2027년 23개/)).toBeVisible();
  await page.getByRole('button', { name: '고치기' }).click();
  await table.getByLabel('경영자 검토 4분기 실적').selectOption('함');
  await table.getByLabel('안전보건 예산 집행 예산').fill('300');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(table.getByRole('row', { name: /경영자 검토/ })).toContainText('100%');
  await expect(table.getByRole('row', { name: /예산 합계/ })).toContainText('300');
  await shot(page, 'goal-plan');
  // 목표를 저장해도 추진계획은 남는다.
  await page.goto('/safety/goals?y=2027&mode=auto');
  await page.getByRole('form', { name: '목표 정하기' }).getByRole('button', { name: /^체크한 목표 \d+개 저장$/ }).click();
  await expect(page.getByRole('list', { name: '목표' })).toBeVisible();
  await page.goto('/print/safety?doc=goal-plan&y=2027&o=l');
  await expect(page.getByRole('cell', { name: '경영자 검토' })).toBeVisible();
});

test('메뉴마다 내용에 맞는 화면이 나온다', async ({ page }) => {
  const on = (menu: string) => page.goto(`/work/${menu}`);
  await add(page, 'risk-assessments', { '작업·공정': `가상용접${RUN}`, 위험요인: '불티 화재', '조치·재평가 기한': day(20) }, { 위험성: '높음' });
  await on('risk-assessments');
  await expect(page.getByRole('region', { name: '작업별 위험' })).toContainText(`가상용접${RUN}`);
  await page.getByRole('link', { name: '개선조치 만들기' }).first().click();
  await seen(page).getByLabel('개선할 내용').fill(`가상가림막${RUN}`);
  await seen(page).getByLabel('조치 기한').fill(day(10));
  await seen(page).getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/risk-actions\?id=/);
  await on('risk-actions');
  await page.getByRole('region', { name: '예정' }).getByLabel(`가상가림막${RUN} 단계 옮기기`).selectOption('진행 중');
  await expect(page.getByRole('region', { name: '진행 중' })).toContainText(`가상가림막${RUN}`);
  await shot(page, 'risk-actions');
  await page.goto('/safety/risk');
  await expect(page.getByRole('list', { name: '위험성평가 단계' })).toContainText('결과 공유·기록 보존');
  await expect(page.getByRole('region', { name: '개선대책' })).toContainText(`가상가림막${RUN}`);
  await shot(page, 'risk');

  await add(page, 'contracts', { '계약 이름': `가상임대${RUN}`, '계약 끝나는 날': day(50), 시작일: day(-100), 상대방: '가상상대' }, { 구분: '임대차' });
  await on('contracts');
  await expect(page.getByRole('region', { name: '기간' })).toContainText('D-50');
  await shot(page, 'contracts');
  await add(page, 'sales', { 내용: `가상수리${RUN}`, '입금·지급 예정일': day(-3), 금액: '1200000', '발생한 날': day(-30), 거래처: '가상보험' }, { 구분: '매출' });
  await add(page, 'sales', { 내용: `가상도료${RUN}`, '입금·지급 예정일': day(4), 금액: '300000', '발생한 날': day(-3), 거래처: '가상도료상' }, { 구분: '매입' });
  await on('sales');
  await expect(page.getByRole('region', { name: '받을 돈 목록' })).toContainText('3일 지남');
  await expect(page.getByRole('region', { name: '줄 돈 목록' })).toContainText('300,000');
  await shot(page, 'sales');
  await add(page, 'leads', { '문의 내용': `가상견적${RUN}`, '다음 연락일': day(1), '문의받은 날': day(0) }, { '들어온 경로': '블로그' });
  await on('leads');
  await page.getByLabel(`가상견적${RUN} 단계 옮기기`).selectOption('입고');
  await expect(page.getByRole('region', { name: '입고', exact: true })).toContainText(`가상견적${RUN}`);
  await shot(page, 'leads');
  await add(page, 'equipment', { '설비 이름': `가상리프트${RUN}`, '설치한 곳': '정비 1구역' }, { 종류: '리프트' });
  await on('equipment');
  await expect(page.getByRole('link', { name: new RegExp(`가상리프트${RUN}`) })).toContainText('쓰는 중');
  await shot(page, 'equipment');
  await add(page, 'expenses', { '지출 내용': `가상부품${RUN}`, '지급 예정일': day(0), 금액: '50000', '지출한 날': day(0) }, { 구분: '부품·자재' });
  await on('expenses');
  await expect(page.getByRole('region', { name: '금액' })).toContainText('부품·자재');
  await shot(page, 'expenses');
  await add(page, 'partners', { '거래처 이름': `가상상사${RUN}`, 담당자: '가상담당', 전화: '02-000-0000' });
  await on('partners');
  await expect(page.getByRole('link', { name: '02-000-0000' })).toHaveAttribute('href', 'tel:020000000');
  await add(page, 'vehicles', { '차량·주차 이름': `가상차${RUN}`, 차량번호: '00가 0000', '주차 호수': 'B100호' }, { 구분: '회사 차량' });
  await on('vehicles');
  await expect(page.getByRole('region', { name: 'B100호' })).toContainText('00가 0000');
  await shot(page, 'vehicles');
  await add(page, 'patrol', { '점검 장소·내용': `가상순회${RUN}`, '점검하는 날': day(0) });
  await on('patrol');
  await expect(page.getByRole('region', { name: '달력' })).toContainText(`가상순회${RUN}`);
  await shot(page, 'patrol');
  // 찾기를 누르거나 목록을 고르면 예전 목록이 나온다.
  await page.getByRole('navigation', { name: '보는 방법' }).getByRole('link', { name: '목록' }).click();
  await expect(page.getByRole('region', { name: '관리대장' })).toContainText(`가상순회${RUN}`);
  await page.goto('/area/safety');
  for (const name of ['운영 기반', '현장 실행', '점검 및 개선']) await expect(page.getByRole('region', { name })).toBeVisible();
  await shot(page, 'safety');
  await page.goto('/safety/plan');
  await expect(page.getByRole('heading', { name: '안전보건 연간계획' })).toBeVisible();
});

test('휴대폰에서도 모든 메뉴가 옆으로 넘치지 않는다', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto('/');
  const { menus } = { menus: ['shareholders', 'officers', 'registry-changes', 'meetings', 'contracts', 'permits', 'insurance', 'cards', 'loans', 'sales', 'expenses', 'fixed-costs', 'taxes', 'closing', 'safety-policy', 'risk-rules', 'risk-training', 'risk-meetings', 'risk-assessments', 'risk-actions', 'risk-share', 'tbm', 'tbm-topics', 'patrol', 'equipment-checks', 'near-miss', 'protective', 'emergency', 'opinions', 'contractors', 'work-safety', 'safety-budget', 'safety-review', 'training-files', 'work-environment', 'msds', 'env-manager', 'air-facility', 'air-log', 'air-measure', 'greenlink', 'filters', 'waste', 'equipment', 'inspections', 'maintenance', 'fire-electric', 'repair-changes', 'technicians', 'partners', 'insurers', 'customers', 'leads', 'supplies', 'vehicles', 'postings', 'notices', 'promo', 'channels'] };
  await page.setViewportSize({ width: 360, height: 780 });
  for (const path of [...menus.map((m) => `/work/${m}`), '/hr/employees', '/hr/employees?view=rank', '/hr/employees?mode=order', '/safety/policy', '/safety/goals', '/safety/goals?mode=auto', '/safety/goals/plan', '/safety/org', '/safety/org?mode=edit', '/safety/plan', '/safety/risk', '/area/safety']) {
    await page.goto(path);
    await expect(seen(page).getByRole('heading').first()).toBeVisible();
    await expect(page.getByText(/Application error|읽지 못했습니다/)).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth), path).toBeLessThanOrEqual(360);
  }
});
