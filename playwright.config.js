import { defineConfig } from '@playwright/test';
const CI = !!process.env.CI;
export default defineConfig({
  testDir: 'tests/e2e', timeout: 120_000, workers: 1, retries: CI ? 1 : 0, reporter: 'list',
  use: {
    channel: 'chromium', viewport: { width: 960, height: 600 }, screenshot: 'only-on-failure',
    baseURL: 'http://localhost:5174',
    launchOptions: { args: CI ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist'] },
  },
  webServer: [
    { command: 'node tests/e2e/support/relay.mjs', port: 8787, reuseExistingServer: !CI },
    { command: 'npx vite --config tests/e2e/support/vite.e2e.config.js', port: 5174, reuseExistingServer: !CI },
  ],
});
