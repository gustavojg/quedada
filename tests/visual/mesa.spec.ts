import { expect, test } from '@playwright/test';
import { ESCENAS, ID, servirEscena } from './escenas.js';

/**
 * Pruebas visuales de la mesa (ADR 0007). Solo dentro de la imagen Docker de Playwright: `pnpm test:visual`.
 * 4 capturas: 360×800 y 1280×800 × «tras la ronda 2» y «plan final», con el reloj fijo, las fuentes cargadas,
 * sin reintentos y con máscaras para la hora de las burbujas y la región de conexión.
 * Las referencias (mesa.spec.ts-snapshots/) las genera gus con `--update-snapshots` en la misma imagen.
 */
const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 1280, height: 800 },
] as const;

for (const vp of VIEWPORTS) {
  for (const escena of ESCENAS) {
    test(`mesa ${escena} a ${vp.width}×${vp.height}`, async ({ page }) => {
      await page.setViewportSize(vp);
      await page.clock.setFixedTime(new Date('2026-11-27T20:00:00+01:00'));
      const eventos = await servirEscena(page, escena);
      await page.goto(`/mesa/${ID}/`);

      const agentes = eventos.filter((e) => e.tipo === 'agente').length;
      await expect(page.locator('article.sf-burbuja')).toHaveCount(agentes);
      if (escena === 'plan-final') await expect(page.locator('article.sf-billete')).toBeVisible();
      else await expect(page.locator('article.sf-billete')).toHaveCount(0);
      await page.evaluate(() => document.fonts.ready);

      await expect(page).toHaveScreenshot(`mesa-${escena}-${vp.width}.png`, {
        mask: [page.locator('article.sf-burbuja time'), page.locator('.sf-mesa__conexion')],
      });
    });
  }
}
