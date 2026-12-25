import { defineConfig } from '@playwright/test';

// 로컬 Supabase가 켜져 있고 seed가 적용되어 있어야 한다. 실행 중인 `npm run dev`가 있으면 그대로 쓴다.
export default defineConfig({
  testDir: './tests/e2e',
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: { baseURL: 'http://localhost:3000', locale: 'ko-KR', trace: 'retain-on-failure' },
  webServer: { command: 'npm run dev', url: 'http://localhost:3000/login', reuseExistingServer: true, env: { ERP_CALENDAR_URL: 'http://127.0.0.1:4599/exec' } },
});
