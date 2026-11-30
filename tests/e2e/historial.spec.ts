import { expect, test, type Page } from '@playwright/test';

/**
 * `pnpm e2e`: /historial/ lista las quedadas con su estado en texto, Tab llega a la fila y Enter abre la
 * transcripción (/historial/<id>/, la mesa en solo lectura). Un segundo caso simula un 500 de GET /api/quedadas
 * y comprueba «Reintentar».
 *
 * Evidencia (no se versiona): lista, carga, vacío, error y transcripción a 360×800 y 1280×800 en
 * test-results/evidencia/ (10 capturas). Sin umbrales de rendimiento.
 */
const NEGOCIACION_MS = 60_000;
test.setTimeout(150_000);

const VIEWPORTS = [
  { width: 360, height: 800 },
  { width: 1280, height: 800 },
] as const;
const ERROR = 'No hemos podido cargar el historial.';
const VACIO = 'Aquí guardaremos vuestras quedadas. La primera tarda menos que el grupo en decir «me da igual».';

const capturar = (page: Page, estado: string, ancho: number) =>
  page.screenshot({ path: `test-results/evidencia/historial-${estado}-${ancho}.png`, fullPage: true });

/** Recoge console.error y pageerror; `ignorar` deja fuera los avisos esperados (p. ej. el 500 simulado). */
function vigilarErrores(page: Page, ignorar?: RegExp) {
  const errores: string[] = [];
  page.on('console', (m) => m.type() === 'error' && !(ignorar && ignorar.test(m.text())) && errores.push(m.text()));
  page.on('pageerror', (e) => errores.push(e.message));
  return errores;
}

/** Quedada rápida por la API; espera a que salga de `negociando`. */
async function quedadaCerrada(page: Page): Promise<{ id: string; estado: string }> {
  const res = await page.request.post('/api/quedadas/rapida');
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };
  let estado = 'negociando';
  await expect
    .poll(
      async () => {
        estado = ((await (await page.request.get(`/api/quedadas/${encodeURIComponent(id)}`)).json()) as { estado: string }).estado;
        return estado;
      },
      { timeout: NEGOCIACION_MS, intervals: [500] },
    )
    .not.toBe('negociando');
  return { id, estado };
}

test('el historial lista la quedada y Enter abre su transcripción en solo lectura', async ({ page }) => {
  const errores = vigilarErrores(page);
  const { id, estado } = await quedadaCerrada(page);
  const href = `/historial/${encodeURIComponent(id)}/`;
  const texto = { esperando_aprobaciones: 'Pendiente', aprobada: 'Aprobada', sin_acuerdo: 'Sin acuerdo', cancelada: 'Cancelada' }[estado];
  expect(texto, `estado ${estado}`).toBeDefined();

  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    await page.goto('/historial/');
    await expect(page.getByRole('heading', { level: 1, name: 'Historial' })).toBeVisible();
    const enlace = page.locator(`a[href="${href}"]:visible`);
    await expect(enlace).toHaveCount(1);
    await expect(page.getByText(/\d+ quedadas? en esta instalación/)).toBeVisible();
    // El estado de la fila, en texto (no solo color).
    const fila = vp.width > 720 ? page.locator('tr', { has: enlace }) : page.locator('article', { has: enlace });
    await expect(fila).toContainText(texto!);
    await capturar(page, 'lista', vp.width);
  }

  // Teclado: Tab llega al enlace de la fila (con foco visible) y Enter abre la transcripción.
  const enlace = page.locator(`a[href="${href}"]:visible`);
  let llegado = false;
  for (let i = 0; i < 60 && !llegado; i++) {
    await page.keyboard.press('Tab');
    llegado = await enlace.evaluate((a) => a === document.activeElement);
  }
  expect(llegado, 'Tab no llega a la fila').toBe(true);
  expect(await enlace.evaluate((a) => a.matches(':focus-visible') && getComputedStyle(a).outlineStyle !== 'none')).toBe(true);
  await page.keyboard.press('Enter');
  await page.waitForURL((u) => u.pathname === href);

  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);
    if (vp.width !== 1280) await page.goto(href);
    await expect(page.getByText('Solo lectura.', { exact: false })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Historial', exact: true }).last()).toHaveAttribute('href', '/historial/');
    await expect(page.locator('article.sf-burbuja').first()).toBeVisible({ timeout: 15_000 });
    if (estado !== 'sin_acuerdo') await expect(page.locator('article.sf-billete')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Me vale', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'No me vale', exact: true })).toHaveCount(0);
    await expect(page.locator('a[href*="/aprobar/"]')).toHaveCount(0);
    await capturar(page, 'transcripcion', vp.width);
  }

  expect(errores).toEqual([]);
});

test('si /api/quedadas falla: aviso y «Reintentar», que recupera la lista; también carga y vacío', async ({ page }) => {
  // El 500 simulado lo anota Chromium como «Failed to load resource»: es el caso que se prueba.
  const errores = vigilarErrores(page, /status of 500/);

  for (const vp of VIEWPORTS) {
    await page.setViewportSize(vp);

    // Carga: la respuesta se retiene hasta hacer la captura de las filas esqueleto.
    let soltar: () => void = () => {};
    const retenida = new Promise<void>((r) => (soltar = r));
    await page.route('**/api/quedadas', async (route) => {
      await retenida;
      await route.fulfill({ status: 200, contentType: 'application/json', body: '[]' });
    });
    await page.goto('/historial/');
    await expect(page.locator('ul[aria-busy="true"] > li')).toHaveCount(3);
    await capturar(page, 'loading', vp.width);
    soltar();

    // Vacío.
    await expect(page.getByText(VACIO)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Quedada rápida' })).toBeVisible();
    await capturar(page, 'empty', vp.width);
    await page.unroute('**/api/quedadas');

    // Error y «Reintentar».
    await page.route('**/api/quedadas', (route) => route.fulfill({ status: 500, body: '{}' }));
    await page.goto('/historial/');
    await expect(page.locator('.sf-historial [role="alert"]')).toContainText(ERROR);
    await capturar(page, 'error', vp.width);
    await page.unroute('**/api/quedadas');
    await page.getByRole('button', { name: 'Reintentar' }).click();
    await expect(page.getByText(ERROR)).toHaveCount(0);
    // La lista real (o el vacío, si la instalación del e2e aún no tiene quedadas).
    await expect(page.locator('.sf-historial__lista, .sf-historial__vacio')).toBeVisible();
  }

  expect(errores).toEqual([]);
});
