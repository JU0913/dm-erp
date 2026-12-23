import { expect, type Page } from '@playwright/test';

const MAIL = process.env.MAILPIT_URL ?? 'http://127.0.0.1:54324';

export async function requestLink(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('이메일로 로그인 링크 받기').fill(email);
  await page.getByRole('button', { name: '로그인 링크 보내기' }).click();
}

export async function login(page: Page, email: string) {
  const search = `${MAIL}/api/v1/search?query=${encodeURIComponent(`to:"${email}"`)}`;
  const latest = async () => (await (await page.request.get(search)).json()).messages[0]?.ID;
  const before = await latest();
  await requestLink(page, email);
  await expect(page.getByText('로그인 링크를 보냈습니다')).toBeVisible();
  await expect.poll(latest).not.toBe(before);
  const mail = await (await page.request.get(`${MAIL}/api/v1/message/${await latest()}`)).json();
  await page.goto(mail.HTML.match(/href="([^"]+)"/)[1].replaceAll('&amp;', '&'));
  await expect(page.getByRole('heading', { name: / 님, / })).toBeVisible();
  expect(new URL(page.url()).pathname).toBe('/');
}
