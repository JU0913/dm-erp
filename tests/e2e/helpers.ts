import { expect, type Page } from "@playwright/test";

export const USERS = {
  admin: "admin@dm-erp.test",
  manager: "manager@dm-erp.test",
  staff: "staff@dm-erp.test",
};

export async function login(page: Page, who: keyof typeof USERS) {
  await page.goto("/login");
  await page.fill("#email", USERS[who]);
  await page.fill("#password", "devpass1234");
  await page.getByRole("button", { name: "로그인", exact: true }).click();
  await page.waitForURL("/");
}

/** 미리보기 iframe 안의 문서 */
export function preview(page: Page) {
  return page.frameLocator('iframe[title$="미리보기"]');
}

export async function chooseEmployee(page: Page, name: string) {
  const value = await page.locator("[name=employee]:visible option", { hasText: name }).first().getAttribute("value");
  await page.selectOption("[name=employee]:visible", value!);
}

export async function setIssuedOn(page: Page, date: string) {
  await page.fill("[name=issued_on]:visible", date);
  await expect(page.getByText(/기준 회사정보:/)).toBeVisible();
}

export async function noHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, "가로 스크롤이 생기지 않아야 한다").toBeLessThanOrEqual(1);
}
