import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './e2e', timeout: 100000, workers: 1, retries: process.env.CI ? 1 : 0,
  use: { baseURL: 'http://127.0.0.1:4182', channel: 'chrome', locale: 'en-US',
    viewport: {width:1360,height:900}, deviceScaleFactor:1, trace:'retain-on-failure',
    launchOptions:{args:['--enable-unsafe-swiftshader']} },
  snapshotPathTemplate: '{testDir}/snapshots/{arg}{ext}',
  expect: {timeout:15000,toHaveScreenshot:{animations:'disabled',maxDiffPixelRatio:0.012}},
  webServer:{command:'npm run preview -- --host 127.0.0.1 --port 4182 --strictPort',
    url:'http://127.0.0.1:4182', reuseExistingServer:!process.env.CI, timeout:60000},
})
