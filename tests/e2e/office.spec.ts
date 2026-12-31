import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

// 개편한 화면을 실제로 눌러 본다. 만든 기록은 끝에 지운다.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const run = Date.now().toString().slice(-6);
const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(new Date());
const plus = (n: number) => new Date(Date.parse(today) + n * 86_400_000).toISOString().slice(0, 10);
const shot = (page: Page, name: string, fullPage = true) => page.screenshot({ path: `test-results/screens/o-${name}.png`, fullPage });
const seen = (page: Page) => page.locator('main:visible');
const title = (page: Page, name: string) => seen(page).getByRole('heading', { level: 1, name, exact: true });
const wide = async (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, 'admin@example.test');
});

async function remove(page: Page, url: string) {
  await page.goto(url);
  await page.getByLabel('상세').getByRole('button', { name: '삭제' }).first().click();
  await expect(page).not.toHaveURL(/id=/);
}
async function add(page: Page, menu: string, fill: () => Promise<unknown>) {
  await page.goto(`/work/${menu}?new`);
  await fill();
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/work/${menu}\\?id=`));
  return page.url();
}

test('모든 메뉴가 열리고, 로고를 누르면 홈으로 간다', async ({ page }) => {
  test.setTimeout(400_000);
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  const hrefs = new Set<string>();
  for (const [number, name] of ['법인·법무관리', '인사·노무관리', '재무·회계관리', '자동차정비사업', '거래처·고객관리', '총무·홍보관리'].entries()) {
    await nav.getByRole('link', { name, exact: true }).click();
    await expect(title(page, name)).toBeVisible();
    await expect(page.getByRole('list', { name: `${name} 핵심 숫자` }).filter({ visible: true }).getByRole('link')).not.toHaveCount(0);
    await shot(page, `dept-${number + 1}`);
    await expect(nav.getByRole('button', { name: `${name} 하위 메뉴` })).toHaveAttribute('aria-expanded', 'true');
    const open = async (): Promise<void> => {
      for (const link of await nav.getByRole('link').all()) hrefs.add((await link.getAttribute('href'))!);
    };
    await open();
    if (name === '자동차정비사업') {
      for (const folder of ['안전보건관리', '위험성평가', '교육\\(담당자·직원\\)', '건강·보건관리', '환경관리', '시설·설비·법정검사', '정비업 인허가']) { await nav.getByRole('button', { name: new RegExp(`^${folder}( 하위 메뉴)?$`) }).click(); await open(); }
    }
  }
  expect(hrefs.size).toBeGreaterThan(50);
  for (const href of hrefs) {
    await page.goto(href);
    await expect(seen(page).getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/Application error|읽지 못했습니다/)).toHaveCount(0);
    const tabs = await page.getByRole('navigation', { name: / 탭$/ }).getByRole('link').evaluateAll((list) => list.map((a) => a.getAttribute('href')!));
    for (const tab of tabs) { await page.goto(tab); await expect(seen(page).getByRole('heading', { level: 1 })).toBeVisible(); }
    if (href !== '/') {
      await page.locator('aside').getByRole('link', { name: 'DM 로고, 전체 홈으로' }).click();
      await expect(page).toHaveURL(/localhost:3000\/$/);
    }
  }
});

test('메뉴 강조와 접기', async ({ page }) => {
  await page.goto('/work/tbm');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  await expect(nav.getByRole('link', { name: '안전점검·TBM' })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('navigation', { name: '현재 위치' })).toHaveCount(0); // 메뉴 경로와 번호는 쓰지 않는다
  await expect(nav.getByText(/^0[1-6]$/)).toHaveCount(0);
  await shot(page, 'tbm-empty');
  await page.getByRole('button', { name: '사이드바 접기' }).click();
  await expect(nav.getByRole('link', { name: '안전점검·TBM' })).toHaveCount(0);
  await page.locator('aside').getByRole('link', { name: 'DM 로고, 전체 홈으로' }).click();
  await expect(page).toHaveURL(/localhost:3000\/$/);
  await page.getByRole('button', { name: '사이드바 펼치기' }).click();
});

test('설비 등록 → 점검 → 개선조치 → 완료 처리 → 출력이 이어진다', async ({ page }) => {
  test.setTimeout(180_000);
  const lift = `가상리프트${run}`;
  const equipment = await add(page, 'equipment', async () => {
    await page.getByLabel('설비 이름').fill(lift);
    await page.getByLabel('종류').selectOption('리프트');
  });
  // 설비를 고르지 않으면 저장되지 않는다
  const check = await add(page, 'equipment-checks', async () => {
    await page.getByLabel('점검 내용').fill(`가상점검${run}`);
    await page.getByLabel('점검하는 날').fill(plus(-1));
    await page.locator('select[name=equipment_id]').selectOption({ label: lift });
    await page.getByLabel('점검 결과').selectOption('조치 필요');
    await page.getByLabel('발견한 위험요인').fill('가상 유압 누유');
  });
  const detail = page.getByLabel('상세').filter({ visible: true });
  await expect(detail.getByText('기한 지남')).toBeVisible();
  await expect(detail.getByText('이어진 개선조치가 없습니다')).toBeVisible();
  await shot(page, 'check-detail');

  // 홈, 현황판, 알림, 달력에 같은 숫자가 나온다
  await page.goto('/dept/repair');
  await page.getByRole('list', { name: '자동차정비사업 핵심 숫자' }).getByRole('link', { name: /^조치 필요/ }).click();
  await expect(page).toHaveURL(/state=action/);
  await expect(title(page, '관리대장 모아 보기')).toBeVisible();
  await expect(seen(page).getByRole('link', { name: `가상점검${run}` })).toBeVisible();
  await page.goto('/');
  await expect(page.getByRole('list', { name: '오늘의 숫자' }).getByRole('link')).toHaveText([/^오늘 할 일/, /^긴급 업무/, /^이번 달 완료율/]);
  await expect(page.getByRole('tabpanel', { name: /^오늘의 주요 업무/ }).getByRole('row', { name: new RegExp(`(?<!· )가상점검${run}`) })).toContainText('D+1');
  const card = seen(page).getByRole('link', { name: /^기한 초과 \d+건/ });
  const shown = Number((await card.innerText()).match(/\d+/)![0]);
  await shot(page, 'home');
  await card.click();
  await expect(page).toHaveURL(/\/tasks\?f=overdue/);
  await expect(page.getByRole('heading', { name: `기한 초과 ${shown}건` })).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(`가상점검${run}`) })).toBeVisible();
  await shot(page, 'tasks-filter');
  // 조치가 필요하다고 적으면 개선조치를 만들 때까지 할 일이 하나 더 나온다.
  await page.goto('/tasks?f=open');
  await expect(seen(page).getByRole('link', { name: new RegExp(`조치하기 · 가상점검${run}`) })).toHaveCount(1);
  await page.getByLabel(/^알림 \d+건/).click();
  await expect(page.getByRole('link', { name: new RegExp(`가상점검${run}`) }).first()).toBeVisible();
  await shot(page, 'alerts', false);

  // 위험요인과 설비가 그대로 넘어간다
  await page.goto(check);
  await detail.getByRole('link', { name: '개선조치 만들기' }).click();
  await expect(page.getByLabel('위험요인')).toHaveValue('가상 유압 누유');
  await expect(page.locator('select[name=equipment_id]')).not.toHaveValue('');
  await page.getByLabel('개선할 내용').fill(`가상조치${run}`);
  await page.getByLabel('조치 기한').fill(plus(5));
  await shot(page, 'action-form');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/\/work\/risk-actions\?id=/);
  const action = page.url();
  await expect(detail.getByRole('link', { name: `가상점검${run}` })).toBeVisible();

  // 근거 없이는 완료되지 않는다
  await detail.getByRole('link', { name: '완료 처리' }).click();
  await page.getByRole('radio', { name: /첨부 파일/ }).check();
  await page.getByLabel(/^다음 조치 기한/).fill(plus(40));
  await page.getByRole('button', { name: '완료로 저장' }).click();
  await expect(page.getByText('첨부한 파일이 없습니다')).toBeVisible();
  await page.getByRole('radio', { name: /종이 서류/ }).check();
  await page.getByRole('button', { name: '완료로 저장' }).click();
  await expect(page.getByText('어디에 보관했는지')).toBeVisible();
  await page.getByLabel('종이 서류 보관 위치').fill('가상 안전 서류철');
  await shot(page, 'finish');
  await page.getByRole('button', { name: '완료로 저장' }).click();
  await expect(detail.getByText(/완료 · 종이 서류 \(가상 안전 서류철\)/)).toBeVisible();
  await expect(page.getByRole('region', { name: /^(예정|완료)$/ }).getByRole('link', { name: `가상조치${run}` })).toHaveCount(2); // 다음 차례
  await detail.getByRole('button', { name: '완료 취소' }).click();
  await expect(detail.getByRole('link', { name: '완료 처리' })).toBeVisible();

  // 첨부
  await detail.getByText('파일 올리기').click();
  await detail.getByLabel(/PDF나 사진/).setInputFiles({ name: '가상사진.png', mimeType: 'image/png', buffer: PNG });
  await detail.getByLabel(/직접 확인했습니다/).check();
  await detail.getByRole('button', { name: '올리기' }).click();
  await expect(detail.getByRole('link', { name: '가상사진.png' })).toBeVisible();
  const file = await page.request.get((await detail.getByRole('link', { name: '가상사진.png' }).getAttribute('href'))!);
  expect([file.status(), file.headers()['content-type']]).toEqual([200, 'image/png']);

  // 설비에 이력이 모인다
  await page.goto(equipment);
  await expect(detail.getByText('점검·수리 이력 3건')).toBeVisible();
  await shot(page, 'equipment');
  await detail.getByRole('button', { name: '삭제' }).click();
  await expect(detail.getByText('삭제할 수 없습니다')).toBeVisible();

  // 출력
  const print = await page.context().newPage();
  await print.goto(check.replace('/work/', '/print/work/'));
  await expect(print.getByRole('heading', { name: '설비별 안전점검' })).toBeVisible();
  await expect(print.getByText('가상 유압 누유')).toBeVisible();
  await expect(print.getByText('(주)', { exact: false })).toBeVisible();
  const pdf = await print.pdf({ preferCSSPageSize: true });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.toString('latin1').match(/\/Type \/Page\b/g)).toHaveLength(1);
  await shot(print, 'print');
  await print.goto('/print/work/risk-actions?state=open');
  await expect(print.getByText('조건: 미완료')).toBeVisible();
  await shot(print, 'print-list');
  await print.close();

  // 정리
  await page.goto('/work/risk-actions');
  for (const url of [action, check]) await remove(page, url);
  await page.goto('/work/risk-actions?view=list');
  await remove(page, (await page.getByRole('region', { name: '관리대장' }).getByRole('link', { name: `가상조치${run}` }).getAttribute('href'))!);
  await remove(page, equipment);
});

test('검색, 기간, 상태로 거르고, 고친 내용이 남는다', async ({ page }) => {
  const a = await add(page, 'taxes', async () => { await page.getByLabel('신고·납부 내용').fill(`가상세금${run}`); await page.getByLabel('신고·납부 기한').fill(plus(10)); await page.getByLabel('금액(원)').fill('1,234,000'); });
  await expect(page.getByLabel('상세').getByText('1,234,000')).toBeVisible();
  const list = page.getByRole('region', { name: '관리대장' });
  const item = list.getByRole('link', { name: `가상세금${run}` });
  await page.getByRole('navigation', { name: '보는 방법' }).getByRole('link', { name: '목록' }).click();
  await list.getByLabel('검색').fill(`가상세금${run}`);
  await list.getByRole('button', { name: '찾기' }).click();
  await expect(item).toHaveCount(1);
  await list.getByLabel('상태').selectOption('overdue');
  await list.getByRole('button', { name: '찾기' }).click();
  await expect(page.getByText('조건에 맞는 기록이 없습니다')).toBeVisible();
  await list.getByLabel('상태').selectOption('open');
  await list.getByLabel('기간').selectOption('prev');
  await list.getByRole('button', { name: '찾기' }).click();
  await expect(item).toHaveCount(0);
  await list.getByRole('link', { name: '조건 지우기' }).click();
  await item.click();
  await page.getByLabel('상세').getByRole('link', { name: '수정' }).click();
  await page.getByLabel('특이사항').fill('가상 메모');
  await page.getByLabel('종이 서류').selectOption('받을 예정');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByLabel('상세').getByText('가상 메모')).toBeVisible();
  await page.goto('/work?state=paper');
  await expect(seen(page).getByRole('link', { name: `가상세금${run}` })).toBeVisible();
  const box = page.getByRole('combobox', { name: '전체 검색' });
  await box.fill(`가상세금${run}`);
  await page.getByRole('listbox', { name: '검색 결과' }).getByRole('option', { name: /관리대장/ }).click();
  await expect(page).toHaveURL(/\/work\/taxes\?id=/);
  await remove(page, a);
});

test('적다가 다른 메뉴에 다녀와도 내용이 남고, 저장하면 비워진다', async ({ page }) => {
  await page.goto('/work/partners?new');
  await page.getByLabel('거래처 이름').fill(`가상거래처${run}`);
  await page.getByLabel('메모').or(page.getByLabel('특이사항')).fill('가상으로 적던 내용');
  const nav = page.getByRole('navigation', { name: '주 메뉴' });
  await nav.getByRole('link', { name: '총무·홍보관리', exact: true }).click();
  await expect(title(page, '총무·홍보관리')).toBeVisible();
  await page.goto('/hr/employees'); // 화면을 완전히 새로 연 경우
  await page.goto('/work/partners?new');
  await expect(page.getByText('적다가 만 내용을 불러왔습니다')).toBeVisible();
  await expect(page.getByLabel('거래처 이름')).toHaveValue(`가상거래처${run}`);
  await expect(page.getByLabel('특이사항')).toHaveValue('가상으로 적던 내용');
  await shot(page, 'draft');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/id=/);
  const url = page.url();
  await page.getByRole('link', { name: '등록', exact: true }).click();
  await expect(page.getByLabel('거래처 이름')).toHaveValue('');
  await page.getByLabel('거래처 이름').fill('버릴 내용');
  await page.reload();
  await page.getByRole('button', { name: '지우고 처음부터' }).click();
  await expect(page.getByLabel('거래처 이름')).toHaveValue('');
  await expect(page.getByText('적다가 만 내용을 불러왔습니다')).toHaveCount(0);
  await remove(page, url);
  // React가 관리하는 칸이 있는 폼(교육 기록)과 기존 폼에서도 남는다
  await page.goto('/tasks?new');
  await page.getByLabel('할 일 (필수)').fill('적던 할 일');
  await page.goto('/');
  await page.goto('/tasks?new');
  await expect(page.getByLabel('할 일 (필수)')).toHaveValue('적던 할 일');
  await page.getByRole('button', { name: '지우고 처음부터' }).click();
});

test('업무 등록 창과 홈 달력', async ({ page }) => {
  const quick = page.getByRole('dialog', { name: '업무 등록' });
  const open = () => page.getByRole('button', { name: '업무 등록' }).click();
  await open();
  await quick.getByLabel('업무 이름').fill(`가상할일${run}`);
  await quick.getByLabel('마감일').fill(plus(1));
  await quick.getByRole('button', { name: '등록' }).click();
  await expect(quick.getByText('할 일에 넣었습니다')).toBeVisible();
  await expect(quick.getByLabel('업무 이름')).toHaveValue('');
  await quick.getByRole('button', { name: '닫기' }).click();
  const calendar = page.getByRole('region', { name: '일정', exact: true });
  await page.goto(`/?m=${plus(1).slice(0, 7)}&day=${plus(1)}`);
  await calendar.getByRole('link', { name: new RegExp(`가상할일${run}`) }).click();
  await page.getByLabel('상세').getByRole('button', { name: '삭제' }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.goto('/');
  // 이름을 보고 목록을 고르고, 사람이 바꾸면 그대로 둔다.
  await open();
  await quick.getByLabel('업무 이름').fill(`가상 원천세 납부 ${run}`);
  await expect(quick.getByLabel('넣을 목록')).toHaveValue('taxes');
  await quick.getByLabel('넣을 목록').selectOption('patrol');
  await quick.getByLabel('업무 이름').fill(`가상순회 부가세${run}`);
  await expect(quick.getByLabel('넣을 목록')).toHaveValue('patrol');
  await quick.getByRole('button', { name: '등록' }).click();
  await expect(page).toHaveURL(/\/work\/patrol\?id=/);
  const made = page.url();
  // 다른 화면에 갔다가 돌아오면 등록 창은 닫혀 있다
  await page.getByRole('link', { name: 'DM 로고, 전체 홈으로' }).filter({ visible: true }).click();
  await expect(page.getByRole('heading', { name: / 님, / })).toBeVisible();
  await expect(quick).toBeHidden();
  await remove(page, made);
  await page.goto('/');
  await calendar.getByRole('link', { name: '다음 달' }).click();
  await expect(page).toHaveURL(/m=\d{4}-\d{2}/);
});

test('외부기관에 맡긴 일이 회신 대기에 나오고, 완료 자료를 확인해야 끝난다', async ({ page }) => {
  await page.getByRole('button', { name: '업무 등록' }).click();
  const quick = page.getByRole('dialog', { name: '업무 등록' });
  await quick.getByLabel('업무 이름').fill(`세무사 자료 요청 ${run}`);
  await expect(quick.getByLabel('넣을 목록')).toHaveValue('requests');
  await quick.getByLabel('마감일').fill(plus(-1));
  await quick.getByRole('button', { name: '등록' }).click();
  await expect(page).toHaveURL(/\/work\/requests\?new/);
  await page.getByLabel('요청한 기관').fill('가상 세무사 사무소');
  await page.getByLabel('요청한 날').fill(plus(-5));
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page).toHaveURL(/\/work\/requests\?id=/);
  const url = page.url();
  await page.goto('/');
  await expect(page.getByRole('region', { name: '오늘 브리핑' })).toContainText('회신이 늦어진 요청');
  const tabs = page.getByRole('tablist', { name: '업무 목록' });
  await tabs.getByRole('tab', { name: /^오늘의 주요 업무/ }).focus();
  await page.keyboard.press('ArrowLeft');
  await expect(tabs.getByRole('tab', { name: /^회신 대기/ })).toHaveAttribute('aria-selected', 'true');
  const row = page.getByRole('tabpanel', { name: /^회신 대기/ }).getByRole('row', { name: new RegExp(`세무사 자료 요청 ${run}`) });
  await expect(row).toContainText('가상 세무사 사무소');
  await expect(row).toContainText('D+1');
  await page.goto(url);
  await page.getByLabel('상세').filter({ visible: true }).getByRole('link', { name: '완료 처리' }).click();
  await page.getByRole('radio', { name: /첨부 파일/ }).check();
  await page.getByRole('button', { name: '완료로 저장' }).click();
  await expect(page.getByText('첨부한 파일이 없습니다')).toBeVisible();
  await remove(page, url);
});

for (const [width, height] of [[1280, 720], [1440, 900], [1920, 1080]]) {
  test(`${width}×${height}에서 홈의 간격과 높이가 기준과 같다`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await page.goto('/');
    await page.waitForLoadState('networkidle');
    expect(await wide(page)).toBeLessThanOrEqual(0);
    const m = await page.evaluate(() => {
      const box = (s: string) => [...document.querySelectorAll<HTMLElement>(s)].filter((e) => e.offsetParent).map((e) => e.getBoundingClientRect());
      const main = document.querySelector('main')!;
      const cut = [...main.querySelectorAll<HTMLElement>('h1, h2, h3, th, button')].filter((e) => e.offsetParent && e.scrollWidth > e.clientWidth + 1 && !e.classList.contains('sr-only')).map((e) => e.textContent);
      const stats = box('main ul[aria-label="오늘의 숫자"] a');
      const cards = box('main section[aria-label]').filter((b) => b.width > 300);
      return { stats: stats.map((b) => [Math.round(b.width), Math.round(b.height)]), gap: Math.round(stats[1].left - stats[0].right), below: Math.round(box('main section[aria-label="업무 목록"]')[0].top - stats[0].bottom), rows: box('main [role=tabpanel] tbody tr').map((b) => Math.round(b.height)), left: Math.round(stats[0].left - main.getBoundingClientRect().left), overflow: cards.filter((b) => b.right > innerWidth).length, controls: box('main a[class*=min-h-10][class*=border], main button[class*=bg-orange]').map((b) => Math.round(b.height)), cut };
    });
    expect(new Set(m.stats.map(String)).size, JSON.stringify(m.stats)).toBe(1);
    expect(m.gap).toBe(20);
    expect(m.below).toBe(24);
    expect(m.left).toBe(width >= 1536 ? 32 : 24);
    for (const h of m.rows) { expect(h).toBeGreaterThanOrEqual(44); expect(h).toBeLessThanOrEqual(48); }
    for (const h of m.controls) expect(h).toBe(40);
    expect(m.overflow).toBe(0);
    expect(m.cut).toEqual([]);
    await shot(page, `home-${width}`);
  });
}

test('민감한 메뉴는 지정받아야 보이고, 카드번호와 주민등록번호는 저장되지 않는다', async ({ page }) => {
  await page.goto('/work/health-checks');
  await expect(page.getByText('관리자도 따로 지정해야 볼 수 있습니다')).toBeVisible();
  await page.goto('/print/work/health-checks');
  await expect(page.getByRole('heading', { name: '접근 권한이 없습니다' })).toBeVisible();
  await page.goto('/work/cards?new');
  await page.getByLabel('카드 이름').fill('가상카드 1234-5678-9012-3456');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('끝 4자리만')).toBeVisible();
  await page.getByLabel('카드 이름').fill('가상 900101-1234567');
  await page.getByRole('button', { name: '저장', exact: true }).click();
  await expect(page.getByText('주민등록번호로 보이는')).toBeVisible();
});

test('직원에게는 관리자 화면이 막힌다', async ({ page, browser }) => {
  const other = await (await browser.newContext({ baseURL: 'http://localhost:3000' })).newPage();
  await login(other, 'staff@example.test');
  await expect(other.getByRole('list', { name: '오늘의 숫자' })).toHaveCount(0);
  for (const path of ['/work/tbm', '/work', '/hr/papers', '/hr/pay', '/tasks']) {
    await other.goto(path);
    await expect(other.getByRole('heading', { name: '접근 권한이 없습니다' })).toBeVisible();
  }
  await other.goto('/dept/hr');
  await expect(other.locator('main').getByRole('link')).toHaveCount(2);
  expect(await (await other.request.get('/api/alerts')).json()).toEqual({ count: 0, items: [] });
  await other.context().close();
  await page.goto('/');
});

for (const [width, height] of [[1366, 650], [1536, 730], [1920, 950]]) {
  test(`${width}×${height} 창에서 현황판과 목록이 스크롤 없이 한 화면에 들어간다`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height });
    const screens = { legal: '/dept/legal', hr: '/dept/hr', finance: '/dept/finance', repair: '/dept/repair', partner: '/dept/partner', general: '/dept/general', tasks: '/tasks', list: '/work/patrol', tabs: '/work/officers', all: '/work', papers: '/hr/papers', employees: '/hr/employees', documents: '/documents', training: '/training', sessions: '/training/sessions', profile: '/corp/profile', bank: '/corp/bank-accounts', sites: '/business/sites', accidents: '/safety/accidents', pay: '/hr/pay' };
    for (const [name, path] of Object.entries(screens)) {
      await page.goto(path);
      await expect(seen(page).getByRole('heading', { level: 1 })).toBeVisible();
      await page.waitForLoadState('networkidle');
      const measured = await page.evaluate(() => {
        const boxes = [...document.querySelectorAll('main section')].filter((s) => (s as HTMLElement).offsetParent).map((s) => s.getBoundingClientRect());
        return { over: document.documentElement.scrollHeight - window.innerHeight, wide: document.documentElement.scrollWidth - window.innerWidth, bottom: Math.max(...boxes.map((b) => b.bottom)) };
      });
      expect(measured.over, `${name} 세로`).toBeLessThanOrEqual(0);
      expect(measured.wide, `${name} 가로`).toBeLessThanOrEqual(0);
      if (name in { legal: 1, hr: 1, finance: 1, repair: 1, partner: 1, general: 1 }) {
        expect(measured.bottom, `${name} 카드 아래`).toBeLessThanOrEqual(height);
        expect(measured.bottom, `${name} 카드가 창을 채움`).toBeGreaterThan(height - 40);
        // 자료가 있는 카드는 첫 줄이 보이고, 보이는 줄은 반쯤 잘리지 않는다
        const cut = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('main .fit-lines, main .fit-table')].filter((l) => l.offsetParent && l.children.length).flatMap((list) => {
          const box = list.closest('[class*="container-type"]')!.getBoundingClientRect();
          const rows = ([...list.children] as HTMLElement[]).filter((r) => r.offsetHeight);
          return !rows.length || rows.at(-1)!.getBoundingClientRect().bottom > box.bottom + 2 ? [list.closest('section')!.getAttribute('aria-label')] : [];
        }));
        expect(cut, `${name} 잘린 카드`).toEqual([]);
      }
      await shot(page, `fit-${width}-${name}`, false);
    }
  });
}

for (const width of [360, 768]) {
  test(`${width}px에서 홈, 현황판, 등록 화면이 넘치지 않고 상세가 화면을 채운다`, async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width, height: 800 });
    const url = await add(page, 'patrol', async () => { await page.getByLabel('점검 장소·내용').fill(`가상 도장부스 앞 통로와 자재 창고 주변 순회점검 ${run}`); await page.getByLabel('점검하는 날').fill(today); });
    await expect(page.getByRole('region', { name: '관리대장' }).filter({ visible: true })).toHaveCount(0); // 목록 대신 상세만
    for (const [name, path] of [['home', '/'], ['dept', '/dept/repair'], ['hr', '/dept/hr'], ['money', '/dept/finance'], ['list', '/work/patrol'], ['detail', url], ['form', '/work/patrol?new'], ['papers', '/hr/papers'], ['pay', '/hr/pay'], ['all', '/work'], ['tasks', '/tasks?f=open']]) {
      await page.goto(path);
      await expect(seen(page).getByRole('heading').first()).toBeVisible();
      expect(await wide(page), name).toBeLessThanOrEqual(0);
      await shot(page, `${width}-${name}`);
    }
    await remove(page, url);
  });
}
