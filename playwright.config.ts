import { defineConfig, devices } from "@playwright/test";

/**
 * 1주차 완료 기준 E2E. 로컬 Supabase(npm run db:start)와 앱 서버가 필요하다.
 * 시작 전에 DB 를 시드 상태로 되돌린다 (E2E_SKIP_RESET=1 로 건너뛰기).
 */
export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 60_000,
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
  },
  webServer: {
    command: "npm run build && npm run start",
    url: "http://127.0.0.1:3000/login",
    reuseExistingServer: true,
    timeout: 300_000,
  },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1366, height: 900 } } },
  ],
});
