import { expect, test, type Page } from '@playwright/test';
import { login } from './helpers';

const TAG = Date.now().toString().slice(-5);
const NAMES = [`가상현장${TAG}`, `가상사무${TAG}`];
const fits = async (page: Page) => expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);

test('꼭 붙일 서류를 보고, 최저임금을 인쇄하고 붙인 기록을 남긴다', async ({ page, context }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  await page.goto('/postings');
  const always = page.getByRole('region', { name: '항상 게시·비치' });
  await expect(always.getByRole('link', { name: /취업규칙/ })).toContainText('아직');
  await page.screenshot({ path: 'test-results/screens/postings.png', fullPage: true });
  await page.getByRole('region', { name: '기간·때에 맞춰 게시' }).getByRole('link', { name: /최저임금/ }).click();
  await expect(page.getByRole('heading', { name: '최저임금 안내', level: 2 })).toBeVisible();
  const [paper] = await Promise.all([context.waitForEvent('page'), page.getByRole('link', { name: /안내문 인쇄/ }).click()]);
  await expect(paper.getByRole('heading', { name: /년 최저임금 안내/ })).toBeVisible();
  const pdf = await paper.pdf({ preferCSSPageSize: true, path: 'test-results/screens/wage.pdf' });
  expect(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await paper.close();

  await page.getByLabel('붙인 곳').fill('가상 게시판');
  await page.getByRole('button', { name: '붙인 기록 저장' }).click();
  await expect(page.getByRole('heading', { name: '지금 붙어 있는 것' })).toBeVisible();
  await expect(page.getByRole('region', { name: '기간·때에 맞춰 게시' }).getByRole('link', { name: /최저임금/ })).toContainText('게시함');
  await page.screenshot({ path: 'test-results/screens/postings-wage.png', fullPage: true });
  await page.goto('/postings?item=labor-law');
  await expect(page.getByRole('link', { name: '근로기준법 보기·인쇄' })).toHaveAttribute('target', '_blank');
  await expect(page.getByRole('link', { name: '근로기준법 보기·인쇄' })).toHaveAttribute('href', 'https://www.law.go.kr/법령/근로기준법');
  await page.goto('/work/insurance');
  await expect(page.getByRole('navigation', { name: '사이트 바로가기' }).getByRole('link', { name: /정보연계센터/ })).toHaveAttribute('href', 'https://www.4insure.or.kr');
  await page.goto('/tasks');
  await expect(page.getByRole('link', { name: /최저임금 안내문 붙이기/ }).filter({ visible: true })).toHaveCount(0);
  await page.goto('/postings?item=wage');
  await page.getByRole('button', { name: '내림' }).click();
  await expect(page.getByRole('region', { name: '기간·때에 맞춰 게시' }).getByRole('link', { name: /최저임금/ })).toContainText('아직');

  await page.getByRole('link', { name: '다른 게시물 기록' }).click();
  await page.getByLabel('서류 이름').fill(`가상 휴무 안내 ${TAG}`);
  await page.getByLabel('붙인 곳').fill('가상 정문');
  await page.getByRole('button', { name: '붙인 기록 저장' }).click();
  await expect(page.getByText('기간 게시는 떼는 날을 적어 주세요.')).toBeVisible();
  await page.getByLabel('바꾸거나 뗄 날').fill('2099-01-05');
  await page.getByRole('button', { name: '붙인 기록 저장' }).click();
  await expect(page.getByRole('heading', { name: `가상 휴무 안내 ${TAG}`, level: 2 })).toBeVisible();
  await page.setViewportSize({ width: 360, height: 740 });
  for (const path of ['/postings', '/postings?item=rules', '/postings/contacts']) { await page.goto(path); await expect(page.getByRole('heading').first()).toBeVisible(); await fits(page); }
});

test('비상연락망을 만들고, 건강진단 등록 화면에서 직원과 받은 날을 확인한다', async ({ page, context }) => {
  page.on('dialog', (dialog) => dialog.accept());
  await login(page, 'admin@example.test');
  for (const [i, name] of NAMES.entries()) {
    await page.goto('/hr/employees?mode=new');
    await page.getByLabel('이름').fill(name);
    await page.getByLabel('입사일').fill('2021-03-02');
    await page.getByLabel('근무 구분').selectOption(i ? '사무직' : '현장직');
    await page.getByLabel('연락처').fill(`010-0000-000${i}`);
    await page.getByRole('button', { name: '저장' }).click();
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await page.goto('/postings/contacts');
  const team = page.getByRole('region', { name: '회사 사람' });
  await expect(team.getByRole('textbox', { name: /번째 이름/ }).first()).toBeVisible();
  const sync = page.getByRole('button', { name: '명부에 맞추기' });
  if (await sync.isVisible()) await sync.click();
  await page.getByRole('button', { name: '직원명부의 연락처로 빈칸 채우기' }).click();
  await page.screenshot({ path: 'test-results/screens/contacts.png', fullPage: true });
  const [paper] = await Promise.all([context.waitForEvent('page'), page.getByRole('button', { name: '저장하고 인쇄' }).click()]);
  await expect(paper.getByRole('row', { name: new RegExp(NAMES[0]) })).toContainText('010-0000-0000');
  await paper.pdf({ preferCSSPageSize: true, path: 'test-results/screens/contacts.pdf' });
  await paper.close();

  await page.goto('/work/health-checks?view=list');
  const grant = page.getByRole('button', { name: '내가 볼 수 있게 하기' });
  await expect(grant.or(page.getByRole('region', { name: '관리대장' }))).toBeVisible();
  if (await grant.isVisible()) { await grant.click(); await expect(page.getByRole('region', { name: '관리대장' })).toBeVisible(); }
  await page.goto('/work/health-checks?new&check=general');
  const roster = page.getByRole('group', { name: /받을 직원/ });
  for (const name of NAMES) await expect(roster.getByRole('checkbox', { name: new RegExp(name) })).toBeChecked();
  await roster.getByLabel(`${NAMES[0]} 받은 날`).fill('2026-12-01');
  await page.getByLabel('검사 예정일').fill(`${new Date().getFullYear()}-12-31`);
  await page.screenshot({ path: 'test-results/screens/checkup.png', fullPage: true });
  await page.getByRole('button', { name: '예정으로 저장' }).click();
  const saved = page.getByRole('region', { name: '받을 직원' });
  await expect(saved.getByRole('listitem').filter({ hasText: NAMES[0] })).toContainText('받음');
  await expect(saved.getByRole('listitem').filter({ hasText: NAMES[1] })).toContainText('아직');
  await page.screenshot({ path: 'test-results/screens/checkup-saved.png', fullPage: true });
  await page.getByRole('link', { name: '수정' }).click();
  await expect(roster.getByLabel(`${NAMES[0]} 받은 날`)).toHaveValue('2026-12-01');
  await page.setViewportSize({ width: 360, height: 740 });
  await fits(page);
});

test('직원에게는 막힌다', async ({ page }) => {
  await login(page, 'staff@example.test');
  for (const path of ['/postings', '/postings/contacts', '/print/postings?doc=contacts']) { await page.goto(path); await expect(page.getByText('권한이 없습니다').first()).toBeVisible(); }
});
