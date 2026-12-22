import { expect, test } from "@playwright/test";
import { chooseEmployee, login, noHorizontalScroll, preview, setIssuedOn } from "./helpers";

test.describe("1주차 완료 기준", () => {
  test("① 상호 변경 시행일 전후의 발행일을 고르면 미리보기 상호가 달라진다", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/documents/new?template=employment_cert");
    const company = preview(page).locator(".issuer td").first();

    await setIssuedOn(page, "2026-12-31");
    await expect(company).toHaveText("주식회사 디엠공업사");
    await setIssuedOn(page, "2027-01-01"); // 개발 시드의 가상 시행일
    await expect(company).toHaveText("주식회사 디엠오토컴플렉스");
    await setIssuedOn(page, "2026-12-31");
    await expect(company).toHaveText("주식회사 디엠공업사");
  });

  test("② 상호를 바꿔도 이미 발행한 문서는 그대로다", async ({ page }) => {
    await login(page, "admin");
    // 재직증명서 발행
    await page.goto("/documents/new?template=employment_cert");
    await setIssuedOn(page, "2026-12-16");
    await chooseEmployee(page, "박예시");
    await page.fill("[name=purpose]:visible", "금융기관 제출");
    await page.getByRole("button", { name: "발행", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "발행", exact: true }).click();
    await page.waitForURL(/\/documents\/[0-9a-f-]{36}$/);
    const docUrl = page.url();
    const issued = page.frameLocator('iframe[title]').locator(".issuer td").first();
    await expect(issued).toHaveText("주식회사 디엠공업사");
    await expect(page.getByText(/증명-2026-\d{4}/).first()).toBeVisible();

    // 같은 날짜에 적용되는 상호 변경 등록
    await page.goto("/corp/profile");
    await page.getByRole("button", { name: "변경 등록" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.locator("#effective_from").fill("2026-12-10");
    await dialog.locator("#legal_name").fill("주식회사 상호변경테스트");
    await dialog.getByRole("button", { name: "저장" }).click();
    await expect(page.getByText(/적용되는 회사정보를 등록했습니다/)).toBeVisible();

    // 새 미리보기는 바뀐 상호, 발행 문서는 그대로
    await page.goto("/documents/new?template=employment_cert");
    await setIssuedOn(page, "2026-12-16");
    await expect(preview(page).locator(".issuer td").first()).toHaveText("주식회사 상호변경테스트");
    await page.goto(docUrl);
    await expect(page.frameLocator('iframe[title]').locator(".issuer td").first()).toHaveText("주식회사 디엠공업사");

    // PDF 도 발행 당시 값으로 내려온다
    const res = await page.request.get(`${docUrl.replace("/documents/", "/api/documents/")}/pdf`);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("application/pdf");
    const body = await res.body();
    expect(body.subarray(0, 5).toString()).toBe("%PDF-");
    expect(body.length).toBeGreaterThan(10_000);
  });

  test("③ 사업장을 바꾸면 주소가 바뀐다", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/documents/new?template=official_letter");
    const sender = preview(page).locator(".letter-head .org-sub");
    await expect(sender).toContainText("서울특별시 서초구 양재동");
    await page.selectOption("[name=site]:visible", { label: "방배 신축장 (예정)" });
    await expect(sender).toContainText("서울특별시 서초구 방배동 남태령 인근");
    await page.selectOption("[name=site]:visible", { label: "성수 사업장 (이전)" });
    await expect(sender).toContainText("서울특별시 성동구 성수동");
  });

  test("공문 발행 → 개정본 → 원본은 개정됨", async ({ page }) => {
    await login(page, "admin");
    await page.goto("/documents/new?template=official_letter");
    await page.fill("[name=recipient]:visible", "가상협력사 대표이사");
    await page.fill("[name=subject]:visible", "정비 일정 협조 요청");
    await page.fill("[name=body]:visible", "1. 귀사의 무궁한 발전을 기원합니다.\n2. 정비 일정 협조를 요청드립니다.");
    await page.getByRole("button", { name: "발행", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "발행", exact: true }).click();
    await page.waitForURL(/\/documents\/[0-9a-f-]{36}$/);
    const original = page.url();
    const docNo = (await page.getByText(/공문-2026-\d{4}/).first().textContent())!.trim();

    await page.getByRole("button", { name: "개정본 만들기" }).click();
    await page.waitForURL((u) => u.toString() !== original);
    await page.fill("[name=subject]:visible", "정비 일정 협조 요청(수정)");
    await page.getByRole("button", { name: "발행", exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "발행", exact: true }).click();
    await expect(page.getByText(`${docNo}-R1`).first()).toBeVisible();
    await page.goto(original);
    await expect(page.getByText("개정됨").first()).toBeVisible();
    await expect(page.frameLocator('iframe[title]').locator(".subject")).toHaveText("정비 일정 협조 요청");
  });
});

test.describe("권한", () => {
  test("직원은 재직증명서를 발행할 수 없고 관리 화면에 들어갈 수 없다", async ({ page }) => {
    await login(page, "staff");
    await page.goto("/documents/new?template=employment_cert");
    await expect(page.getByText("이 양식을 발행할 권한이 없습니다")).toBeVisible();
    await expect(page.getByRole("button", { name: "발행", exact: true })).toBeDisabled();
    await page.goto("/settings/users");
    await expect(page.getByText("이 화면을 볼 권한이 없습니다")).toBeVisible();
    await page.goto("/corp/bank-accounts");
    await expect(page.getByText("계좌 정보는 대표/관리자와 부서담당만")).toBeVisible();
  });

  test("로그인하지 않으면 PDF 를 받을 수 없다", async ({ request }) => {
    const res = await request.get("/api/documents/00000000-0000-4000-8000-000000000000/pdf", { maxRedirects: 0 });
    expect(res.status()).toBe(401);
  });
});

test.describe("④ 휴대폰 화면", () => {
  for (const size of [{ width: 360, height: 780 }, { width: 390, height: 844 }]) {
    test(`${size.width}px 에서 깨지지 않는다`, async ({ browser }) => {
      const ctx = await browser.newContext({ viewport: size, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
      const page = await ctx.newPage();
      await login(page, "admin");
      await noHorizontalScroll(page);
      await page.screenshot({ path: `test-results/mobile-${size.width}-home.png` });

      await page.getByRole("button", { name: "메뉴 열기" }).click();
      await page.getByRole("dialog").getByRole("button", { name: /법인관리/ }).click();
      await expect(page.getByRole("link", { name: /법인정보/ })).toBeVisible();
      await page.getByRole("link", { name: /법인정보/ }).click();
      await page.waitForURL("/corp/profile");
      await noHorizontalScroll(page);
      await page.screenshot({ path: `test-results/mobile-${size.width}-profile.png`, fullPage: true });

      await page.goto("/documents/new?template=employment_cert");
      await expect(page.getByRole("tab", { name: "입력" })).toBeVisible();
      await noHorizontalScroll(page);
      await page.screenshot({ path: `test-results/mobile-${size.width}-form.png` });
      await page.getByRole("tab", { name: "미리보기" }).click();
      await expect(preview(page).locator(".cert-title")).toBeVisible();
      await noHorizontalScroll(page);
      await page.screenshot({ path: `test-results/mobile-${size.width}-preview.png` });
      await ctx.close();
    });
  }
});
