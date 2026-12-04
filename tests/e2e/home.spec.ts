import { expect, test } from '@playwright/test';
import { E2E_COMMIT } from '../../playwright.config.js';

/** `pnpm e2e`: navegador real contra `pnpm start` (playwright.config.ts levanta el servidor). */
test('la portada carga con su navegación y sin errores de consola', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.getByRole('navigation', { name: 'Principal' })).toBeVisible();
  expect(errors).toEqual([]);
});

test('/health responde ok con el commit que fija la config (SF_COMMIT)', async ({ request }) => {
  const res = await request.get('/health');
  expect(await res.json()).toMatchObject({ ok: true, commit: E2E_COMMIT });
});

test.describe('portada', () => {
  const PLAN_DEMO = 'Cines Renoir Princesa';

  test('a 360×800 «Quedada rápida» se ve sin hacer scroll', async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto('/');
    const boton = page.getByRole('button', { name: 'Quedada rápida' });
    await expect(boton).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => window.scrollY)).toBe(0);
  });

  test('la demo saca su primera burbuja en < 2 s y llega al billete del plan final', async ({ page }) => {
    const t0 = Date.now();
    await page.goto('/');
    const log = page.getByRole('log', { name: 'Mensajes de la mesa de ejemplo' });
    await expect(log.locator('.sf-burbuja:not(.sf-burbuja--esqueleto)').first()).toBeVisible({ timeout: 2000 });
    expect(Date.now() - t0).toBeLessThan(2000);
    await expect(log.getByRole('heading', { name: PLAN_DEMO })).toBeVisible({ timeout: 30_000 });
    await expect(log).toContainText(/ACUERDO|ELEGIDO POR VOTACIÓN/);
    // «Ver otra vez» vuelve a empezar.
    await page.getByRole('button', { name: 'Ver otra vez' }).click();
    await expect(log.getByRole('heading', { name: PLAN_DEMO })).toHaveCount(0);
  });

  test('con prefers-reduced-motion la demo enseña el final directamente', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/');
    await expect(page.getByRole('log').getByRole('heading', { name: PLAN_DEMO })).toBeVisible({ timeout: 5000 });
  });

  test('«Quedada rápida» lleva a /mesa/<id>/ y la quedada termina', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Quedada rápida' }).click();
    await page.waitForURL(/\/mesa\/[A-Za-z0-9_-]+\/$/);
    await expect(page.locator('.sf-billete').first()).toBeVisible({ timeout: 30_000 });
  });

  test('si «Quedada rápida» falla, avisa bajo el botón y el botón vuelve a estar activo', async ({ page }) => {
    await page.route('**/api/quedadas/rapida', (r) => r.fulfill({ status: 500, body: '{}' }));
    await page.goto('/');
    const boton = page.getByRole('button', { name: 'Quedada rápida' });
    await boton.click();
    // Next tiene su propio role=alert (el anunciador de rutas, vacío): se busca el de la portada.
    await expect(page.getByRole('main').getByRole('alert')).toHaveText('No hemos podido empezar la quedada. Prueba otra vez.');
    await expect(boton).toBeEnabled();
    await expect(boton).not.toHaveAttribute('aria-busy', 'true');
  });

  test('Tab recorre salto, navegación, «Quedada rápida», «Crear una quedada», «Ver otra vez» y el FAQ', async ({ page }) => {
    await page.goto('/');
    await page.locator('.sf-nav__toggle[data-js]').waitFor({ state: 'attached' }).catch(() => undefined);
    const nombres: string[] = [];
    for (let i = 0; i < 40; i++) {
      await page.keyboard.press('Tab');
      nombres.push(await page.evaluate(() => (document.activeElement?.textContent ?? '').trim().replace(/\s+/g, ' ')));
    }
    const idx = (t: string) => nombres.findIndex((n) => n.startsWith(t));
    expect(idx('Saltar')).toBe(0);
    const orden = ['Quedada rápida', 'Crear una quedada', 'Ver otra vez', '¿Hay que crear una cuenta?'].map(idx);
    for (const i of orden) expect(i).toBeGreaterThan(0);
    expect([...orden].sort((a, b) => a - b)).toEqual(orden);
    // El FAQ abre con Enter.
    const faq = page.locator('details').first();
    await faq.locator('summary').focus();
    await page.keyboard.press('Enter');
    await expect(faq).toHaveAttribute('open', '');
    // Foco visible en ladrillo.
    const color = await page.evaluate(() => getComputedStyle(document.activeElement!).outlineColor);
    expect(color).toBe('rgb(178, 57, 27)');
  });

  for (const ancho of [320, 375, 768, 1024, 1440]) {
    test(`sin scroll horizontal a ${ancho} px`, async ({ page }) => {
      await page.setViewportSize({ width: ancho, height: 900 });
      await page.goto('/');
      await page.evaluate(() => document.fonts.ready);
      const { scroll, ancho: visible } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, ancho: window.innerWidth }));
      expect(scroll).toBeLessThanOrEqual(visible);
    });
  }
});
