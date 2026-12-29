import { deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

const RUN = String(Date.now()).slice(-6);
const NAMES = { panel: `가상판금${RUN}`, paint: `가상도장${RUN}`, chief: `가상공장${RUN}` };
/** 단색 PNG. 실제 사진 대신 쓴다. */
function png(w: number, h: number): Buffer {
  const crc = (b: Buffer) => { let c = ~0; for (const x of b) { c ^= x; for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1)); } return ~c >>> 0; };
  const part = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]); const out = Buffer.alloc(body.length + 8); out.writeUInt32BE(data.length, 0); body.copy(out, 4); out.writeUInt32BE(crc(body), body.length + 4); return out; };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head.set([8, 2, 0, 0, 0], 8);
  const row = Buffer.concat([Buffer.from([0]), Buffer.alloc(w * 3, 150)]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), part('IHDR', head), part('IDAT', deflateSync(Buffer.concat(Array<Buffer>(h).fill(row)))), part('IEND', Buffer.alloc(0))]);
}
const photo = { name: '작업.png', mimeType: 'image/png', buffer: png(1400, 1000) };
const panel = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const next = (page: Page) => page.getByRole('button', { name: '저장하고 다음' }).click();

test('근골격계 조사를 순서대로 채우면 보고서 한 권이 된다', async ({ page }) => {
  test.setTimeout(240_000);
  await login(page, 'admin@example.test');
  for (const [name, department, position] of [[NAMES.panel, '판금부', '기사'], [NAMES.paint, '도장부', '기사'], [NAMES.chief, '', '공장장']]) {
    await page.goto('/hr/employees?mode=new');
    await page.getByLabel('이름').fill(name);
    await page.getByRole('textbox', { name: '부서' }).fill(department);
    await page.getByLabel('직위').fill(position);
    await page.getByLabel('입사일').fill('2023-03-01');
    await page.getByRole('button', { name: '저장' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  // 할 일과 통합 현황판에서 바로 들어온다
  await page.goto('/checks');
  await expect(page.getByRole('main').getByText('근골격계 유해요인조사').first()).toBeVisible();
  await page.goto('/work/musculoskeletal');
  await expect(page.getByText('기한 2027년 5월 24일')).toBeVisible();
  await page.getByRole('button', { name: '조사 시작하기' }).or(page.getByRole('navigation', { name: '조사 순서' })).waitFor();
  if (await page.getByRole('button', { name: '조사 시작하기' }).isVisible()) await page.getByRole('button', { name: '조사 시작하기' }).click();
  // 1. 대상은 판금·도장·공장장으로 자동 설정
  const one = panel(page, '조사 준비');
  await one.waitFor();
  for (const n of Object.values(NAMES)) {
    // 이미 시작한 조사라면 새로 들어온 직원은 직접 더한다
    const add = one.getByLabel('대상 직원 더하기');
    if (await add.locator('option', { hasText: n }).count()) await add.selectOption({ label: n });
    await expect(one.getByRole('listitem').filter({ hasText: n })).toBeVisible();
  }
  await one.getByLabel('조사일').fill('2027-05-20');
  await one.getByLabel('조사자').fill('가상조사');
  await one.getByLabel('사업장 담당자').fill('가상담당');
  await page.screenshot({ path: 'test-results/screens/m1.png' });
  await next(page);
  // 2. 증상조사 답 → 통계
  const two = panel(page, '증상조사 답 옮기기');
  await two.getByRole('button', { name: '내가 볼 수 있게 하기' }).or(two.getByRole('heading', { name: '자동 통계' })).waitFor();
  if (await two.getByRole('button', { name: '내가 볼 수 있게 하기' }).isVisible()) await two.getByRole('button', { name: '내가 볼 수 있게 하기' }).click();
  await two.getByRole('button', { name: NAMES.panel }).first().click();
  await two.getByRole('button', { name: '남', exact: true }).click();
  await two.getByLabel('나이(만)').fill('41');
  await two.getByRole('button', { name: '힘듦', exact: true }).click();
  await two.getByRole('button', { name: '예', exact: true }).click();
  await two.getByRole('checkbox', { name: '허리' }).check();
  await two.getByLabel('허리 2. 기간').selectOption({ label: '1달~6개월 미만' });
  await two.getByLabel('허리 3. 정도').selectOption({ label: '심한 통증' });
  await two.getByLabel('허리 4. 빈도').selectOption({ label: '1주일에 1번' });
  await expect(two.getByText('판정: 통증호소자')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/m2.png' });
  await two.getByRole('button', { name: `${NAMES.panel} 답 저장` }).click();
  await expect(two.getByRole('row').filter({ hasText: '판금부' })).toContainText('100%');
  await next(page);
  // 3. 부담작업 체크
  const three = panel(page, '작업 확인·체크리스트');
  await three.getByRole('checkbox', { name: /^패널·범퍼 탈부착 4호/ }).check();
  await three.getByRole('checkbox', { name: /^패널·범퍼 탈부착 9호/ }).check();
  await page.screenshot({ path: 'test-results/screens/m3.png' });
  await next(page);
  // 4. 점수
  const four = panel(page, '작업장 상황·점수');
  await four.getByLabel('작업부하(A)').first().selectOption('4');
  await four.getByLabel('작업빈도(B)').first().selectOption('3');
  await expect(four.getByText('총점수 12')).toBeVisible();
  await four.getByRole('button', { name: '변화 있음' }).first().click();
  await four.getByLabel('작업 설비 언제부터').fill('2026년 5월');
  await page.screenshot({ path: 'test-results/screens/m4.png' });
  await next(page);
  // 5. 사진 위에 직접 표시하고 옮기고 지운다. 사진 파일은 바뀌지 않는다
  const five = panel(page, '사진·유해요인');
  await five.getByText('작업 사진 올리기').or(five.getByRole('application')).first().waitFor();
  if (!(await five.getByRole('application').count())) {
    await five.locator('input[type=file]').setInputFiles(photo);
  }
  const canvas = five.getByRole('application', { name: '부담 부위 표시' });
  await expect(canvas).toBeVisible();
  const src = await canvas.locator('image').getAttribute('href');
  const before = await (await page.request.get(src!)).body();
  await five.getByRole('button', { name: '허리', exact: true }).click();
  await canvas.click({ position: { x: 120, y: 90 } });
  await expect(five.getByRole('button', { name: /1 허리/ })).toBeVisible();
  await five.getByRole('button', { name: 'AI 없이 기본 글·그림 넣기' }).click();
  await expect(five.getByLabel('원인 1')).toHaveValue(/목이나 허리를 굽히거나/);
  await page.screenshot({ path: 'test-results/screens/m5.png' });
  if (process.env.FAKE_AI) {
    await five.getByRole('checkbox', { name: '적어 둔 글과 그림도 새로 만들기' }).check();
    await five.getByRole('button', { name: 'AI로 한 번에 만들기' }).click();
    await expect(five.getByText('AI 초안을 넣었습니다')).toBeVisible({ timeout: 30_000 });
    await expect(five.getByLabel('원인 1')).toHaveValue(/AI가 쓴 원인/);
    await expect(five.getByRole('button', { name: /[12] (허리|어깨) ?/ })).toHaveCount(2); // 사진 밖의 점은 버린다
    await page.screenshot({ path: 'test-results/screens/m5b.png' });
  }
  expect((await (await page.request.get(src!)).body()).equals(before)).toBe(true);
  await next(page);
  // 6. REBA는 자동으로 계산한다
  const six = panel(page, 'REBA·개선의견');
  await six.getByRole('button', { name: '앞으로 20~60°, 뒤로 20° 넘게' }).click();
  await expect(six.getByText(/REBA \d+점/)).toBeVisible();
  await expect(six.getByRole('img').first()).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/m6.png' });
  await next(page);
  // 7. 법규와 개선계획
  const seven = panel(page, '법규 이행·개선계획');
  await expect(seven.getByRole('button', { name: '양호' })).toHaveCount(4);
  for (const b of await seven.getByRole('button', { name: '양호' }).all()) { await b.click(); await expect(b).toHaveAttribute('aria-pressed', 'true'); }
  await expect(seven.getByText('1순위 · 패널·범퍼 탈부착')).toBeVisible();
  await seven.getByLabel('추진 일정').first().fill('2027년 7월');
  if (process.env.FAKE_AI) {
    await seven.getByRole('button', { name: 'AI로 바뀐 법규 확인' }).click();
    await expect(seven.getByText('고시 번호가 바뀌었습니다.')).toBeVisible({ timeout: 30_000 });
    await expect(seven.getByRole('link', { name: '가짜' })).toHaveCount(0);
    await page.screenshot({ path: 'test-results/screens/m7.png' });
    await seven.getByRole('button', { name: '이 내용으로 바꾸기' }).click();
  }
  await next(page);
  // 8. 교육
  const eight = panel(page, '예방교육');
  await eight.getByRole('button', { name: 'AI 없이 기본 자료 넣기' }).click();
  await eight.getByLabel('교육일').fill('2027-06-01');
  await eight.getByLabel('대상자 남').fill('3');
  await page.screenshot({ path: 'test-results/screens/m8.png' });
  await next(page);
  await page.screenshot({ path: 'test-results/screens/m9.png' });
  // 인쇄: 대상자마다 2쪽, 보고서에는 이름과 점수, 표시가 들어간다
  const id = (await page.getByRole('link', { name: '보고서 인쇄' }).getAttribute('href'))!.match(/id=([0-9a-f-]{36})/)![1];
  await page.goto(`/print/work/musculoskeletal?id=${id}&part=symptom`);
  const paper = page.locator('iframe').contentFrame();
  const count = await paper.locator('.sheet').count();
  expect(count % 2).toBe(0);
  expect(count).toBeGreaterThanOrEqual(6);
  await expect(paper.getByText(NAMES.paint).first()).toBeVisible();
  await page.getByRole('link', { name: '보고서 전체' }).click();
  await expect(paper.getByRole('heading', { name: '인간공학적 정밀조사표' })).toBeVisible();
  await expect(paper.getByText('가상조사').first()).toBeVisible();
  await expect(paper.locator('.sheet image').first()).toBeVisible();
  await expect(paper.locator('tr').filter({ hasText: '제660조(통지 및 사후조치)' }).locator('.box').first()).toHaveText('✓');
  const spill = await paper.locator('body').evaluate((body) => [...body.querySelectorAll<HTMLElement>('.sheet')].flatMap((s, i) => { const foot = s.querySelector('.foot')!.getBoundingClientRect().top; return [...s.querySelectorAll('table, figure')].some((t) => t.getBoundingClientRect().bottom > foot + 1) ? [i + 1] : []; }));
  expect(spill).toEqual([]);
  await page.screenshot({ path: 'test-results/screens/m10.png' });
  await page.getByRole('link', { name: '교육자료' }).click();
  await expect(paper.locator('.sheet')).toHaveCount(2);
  // 다음 검사가 처음 상태에서 시작하도록 건강정보 권한을 거둔다
  await page.goto('/settings/users');
  const grant = page.getByRole('region', { name: '건강진단을 볼 수 있는 사람' });
  page.once('dialog', (d) => void d.accept());
  await grant.getByRole('button', { name: '권한 거두기' }).click();
  await expect(grant.getByRole('button', { name: '권한 거두기' })).toHaveCount(0);
});

test('360px 휴대폰에서도 넘치지 않고, 직원은 볼 수 없다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.setViewportSize({ width: 360, height: 800 });
  for (let step = 1; step <= 9; step += 1) {
    await page.goto(`/work/musculoskeletal?step=${step}`);
    await page.getByRole('navigation', { name: '조사 순서' }).waitFor();
    expect(await page.evaluate(() => document.documentElement.scrollWidth), `${step}번`).toBeLessThanOrEqual(360);
  }
  await page.goto('/hr/links');
  await expect(page.getByRole('heading', { level: 1 }).filter({ visible: true })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.context().clearCookies();
  await login(page, 'staff@example.test');
  for (const path of ['/work/musculoskeletal', '/hr/links']) { await page.goto(path); await expect(page.getByRole('heading', { name: '접근 권한이 없습니다' }).filter({ visible: true })).toBeVisible(); }
});

test('드라이브 주소를 붙여 넣으면 인사 화면에서 바로 열 수 있다', async ({ page }) => {
  await login(page, 'admin@example.test');
  await page.goto('/hr/links');
  await page.getByLabel(/한 줄에 하나씩/).fill(`근로계약 | 가상계약서${RUN} | https://evil.example/a`);
  await page.getByRole('button', { name: '모두 연결' }).click();
  await expect(page.getByText('1번째 줄을 읽지 못했습니다')).toBeVisible();
  await page.getByLabel(/한 줄에 하나씩/).fill(`근로계약 | 가상계약서${RUN} | https://docs.google.com/spreadsheets/d/x${RUN}/edit\n직원명부 | 가상명부${RUN} | https://drive.google.com/file/d/y${RUN}/view`);
  await page.getByRole('button', { name: '모두 연결' }).click();
  await expect(page.getByText('2개를 연결했습니다.')).toBeVisible();
  for (const [path, name] of [['/hr/papers', `가상계약서${RUN}`], ['/hr/employees', `가상명부${RUN}`]]) {
    await page.goto(path);
    await expect(page.getByRole('main').getByRole('link', { name }).filter({ visible: true })).toHaveAttribute('target', '_blank');
  }
  await page.screenshot({ path: 'test-results/screens/l1.png' });
  await page.goto('/hr/links');
  await page.screenshot({ path: 'test-results/screens/l2.png' });
  // C드라이브 위치를 넣으면 같은 이름의 연결이 바뀌고, 단추가 드라이브 대신 파일을 연다. 시험 서버는 회사 PC가 아니라 위치만 알려 준다.
  await page.getByLabel(/한 줄에 하나씩/).fill(`근로계약 | 가상계약서${RUN} | "C:\\가상 폴더\\계약서${RUN}.xlsx"`);
  await page.getByRole('button', { name: '모두 연결' }).click();
  await expect(page.getByText('1개가 이제 C드라이브에서 열립니다.')).toBeVisible();
  await page.goto('/hr/papers');
  await expect(page.getByRole('main').getByRole('link', { name: `가상계약서${RUN}` })).toHaveCount(0);
  await page.getByRole('main').getByRole('button', { name: `가상계약서${RUN}` }).click();
  await expect(page.getByText('회사 PC에서 켠 ERP에서만 열립니다.')).toBeVisible();
  await page.screenshot({ path: 'test-results/screens/l3.png' });
  await page.goto('/hr/links');
  await page.screenshot({ path: 'test-results/screens/l4.png' });
  for (const name of [`가상계약서${RUN}`, `가상명부${RUN}`]) {
    await page.goto('/hr/links');
    await page.getByRole('listitem').filter({ hasText: name }).getByRole('link', { name: '고치기' }).click();
    page.once('dialog', (d) => void d.accept());
    await page.getByRole('button', { name: '연결 지우기' }).click();
    await expect(page.getByRole('main').getByRole('listitem').filter({ hasText: name })).toHaveCount(0);
  }
});
