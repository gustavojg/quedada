import { expect, test } from '@playwright/test';
import { PAGES } from '../../web/src/lib/site.js';

/**
 * `pnpm e2e`: estabilidad visual a 360 px. Mide el CLS (suma de `layout-shift` sin `hadRecentInput`, con
 * PerformanceObserver desde antes de cargar) en la portada y en cada ruta de PAGES, y exige < 0,05.
 *
 * Es determinista: los chunks de JS se sirven con 1 s de retraso para que el navegador pinte el HTML
 * exportado bastante antes de hidratar (con 400 ms el salto solo se registraba en la mitad de las
 * ejecuciones); así un salto entre el HTML de servidor y el hidratado (p. ej. la cabecera móvil al marcar
 * `data-js`) se mide siempre, no solo en máquinas lentas. Al leer se vacía el observer con
 * takeRecords(): sus callbacks llegan cuando el navegador quiere. Lighthouse (`pnpm lighthouse`) sigue
 * siendo informativo; este test sí bloquea.
 */
const MAX_CLS = 0.05;
const routes = [...new Set(['/', ...PAGES])];

interface ClsWindow {
  __cls: { value: number; shifts: string[]; take(): void };
}

test.use({ viewport: { width: 360, height: 740 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });

for (const route of routes) {
  test(`CLS < ${MAX_CLS} a 360 px en ${route}`, async ({ page }) => {
    await page.route('**/_next/static/**/*.js', async (r) => {
      await new Promise((ok) => setTimeout(ok, 1000));
      await r.continue();
    });
    await page.addInitScript(() => {
      type Shift = PerformanceEntry & { value: number; hadRecentInput: boolean; sources?: { node?: Node | null }[] };
      const state = { value: 0, shifts: [] as string[], take: () => {} };
      const add = (entries: PerformanceEntryList) => {
        for (const e of entries as Shift[]) {
          if (e.hadRecentInput) continue;
          state.value += e.value;
          const nodes = (e.sources ?? []).map((s) => (s.node instanceof Element ? `${s.node.tagName.toLowerCase()}.${s.node.className}` : String(s.node?.nodeName)));
          state.shifts.push(`${e.value.toFixed(4)} a los ${e.startTime.toFixed(0)} ms: ${nodes.join(', ')}`);
        }
      };
      const observer = new PerformanceObserver((list) => add(list.getEntries()));
      observer.observe({ type: 'layout-shift', buffered: true });
      state.take = () => add(observer.takeRecords());
      // Chromium headless solo produce frames cuando algo los pide; sin frames entre el pintado del HTML y
      // la hidratación no hay «frame anterior» y el salto no se registra. El bucle de rAF los fuerza.
      const tick = () => requestAnimationFrame(tick);
      tick();
      (window as unknown as ClsWindow).__cls = state;
    });
    await page.goto(route);
    // Hidratado: Nav marca data-js en el botón del menú (si hay navegación); fuentes cargadas.
    if (await page.locator('.sf-nav__toggle').count()) await page.locator('.sf-nav__toggle[data-js]').waitFor({ state: 'attached' });
    await page.evaluate(() => document.fonts.ready);
    // Dos frames y un margen para que el navegador registre el último cambio de maquetación.
    await page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
    await page.waitForTimeout(300);
    const { value, shifts } = await page.evaluate(() => {
      const s = (window as unknown as ClsWindow).__cls;
      s.take();
      return { value: s.value, shifts: s.shifts };
    });
    test.info().annotations.push({ type: 'cls', description: `${route}: ${value.toFixed(4)}` });
    expect(value, `CLS ${value.toFixed(4)} en ${route} a 360 px:\n${shifts.join('\n')}`).toBeLessThan(MAX_CLS);
  });
}
