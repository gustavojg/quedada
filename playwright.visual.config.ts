import { defineConfig, devices } from '@playwright/test';

/**
 * `pnpm test:visual` (ADR 0007): pruebas visuales de la mesa, SOLO dentro de la imagen Docker
 * mcr.microsoft.com/playwright:v<versión de @playwright/test>-noble (scripts/test-visual.ts). Config aparte:
 * playwright.config.ts y `pnpm e2e` no cambian. Mismo servidor que el e2e, con su propio DATA_DIR y puerto.
 * Las referencias (tests/visual/*-snapshots/) se generan con `--update-snapshots` en la misma imagen, en un
 * commit aparte que aprueba gus.
 */
const PORT = Number(process.env.VISUAL_PORT ?? 3200);

export default defineConfig({
  testDir: 'tests/visual',
  retries: 0,
  workers: 1,
  expect: { toHaveScreenshot: { threshold: 0.2, maxDiffPixelRatio: 0.01 } },
  use: {
    ...devices['Desktop Chrome'],
    baseURL: `http://127.0.0.1:${PORT}`,
    locale: 'es-ES',
    timezoneId: 'Europe/Madrid',
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  },
  webServer: {
    command: 'pnpm start',
    url: `http://127.0.0.1:${PORT}/health`,
    env: { PORT: String(PORT), HOST: '127.0.0.1', DATA_DIR: 'data/visual' },
    reuseExistingServer: false,
  },
});
