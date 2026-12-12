const { defineConfig, devices } = require('@playwright/test');
const chromiumLaunch = process.env.CHROMIUM_EXECUTABLE_PATH ? { executablePath:process.env.CHROMIUM_EXECUTABLE_PATH, args:['--no-sandbox'] } : {};
module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }], ['json', { outputFile: 'test-results/results.json' }]] : 'list',
  use: { baseURL: 'http://127.0.0.1:8765', trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    // WebKit iPad runs are slower in CI; long multi-step specs hit 30 s there with no
    // stuck element (probe #213). Chromium keeps the stricter 30 s default.
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: chromiumLaunch } },
    // Every PR: iPad viewports, touch and mobile emulation in Chromium (layout and touch coverage).
    { name: 'chromium-ipad', use: { ...devices['iPad (gen 7) landscape'], browserName: 'chromium', launchOptions: chromiumLaunch } },
    { name: 'chromium-ipad-portrait', use: { ...devices['iPad (gen 7)'], browserName: 'chromium', launchOptions: chromiumLaunch } },
    // WebKit engine checks: on request (`ci: webkit`), weekly, and for release tags (see ci.yml).
    { name: 'ipad-touch', timeout: 60000, use: { ...devices['iPad (gen 7) landscape'], browserName: 'webkit' } },
    { name: 'ipad-portrait', timeout: 60000, use: { ...devices['iPad (gen 7)'], browserName: 'webkit' } },
  ],
  webServer: { command: 'python3 -m http.server 8765 --bind 127.0.0.1', url: 'http://127.0.0.1:8765', reuseExistingServer: !process.env.CI, timeout: 15000 },
});
