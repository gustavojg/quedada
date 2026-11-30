import { expect, test, type Page } from '@playwright/test';

/**
 * `pnpm e2e`: «Nueva quedada» → mesa en directo por SSE, reconexión sin duplicados y ancho de 320 a 1440 px.
 *
 * playwright.config.ts arranca `pnpm start` sin fijar TURNO_PAUSA_MS, así que la negociación va a su ritmo
 * por defecto (400 ms entre eventos, unos 10 s por quedada; README, «Mediciones»). Esa pausa es la que deja
 * ver los mensajes de uno en uno y cortar la red a mitad, así que los timeouts son amplios.
 */
const NEGOCIACION_MS = 60_000;
test.setTimeout(120_000);

const burbujas = (page: Page) => page.locator('article.sf-burbuja');
const billete = (page: Page) => page.locator('article.sf-billete');

/** Tipos de evento de un GET completo de /api/quedadas/<id>/eventos (el stream no se cierra solo: se lee hasta el final de la negociación). */
async function tiposDeEventos(page: Page, id: string): Promise<string[]> {
  return page.evaluate(async (url) => {
    const ctrl = new AbortController();
    const res = await fetch(url, { signal: ctrl.signal });
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let texto = '';
    const fin = /event: (plan_final|cierre)\n/;
    const sinPlan = /event: moderador\nid: \d+\ndata: [^\n]*"choques"/;
    const limite = Date.now() + 10_000;
    while (!fin.test(texto) && !sinPlan.test(texto) && Date.now() < limite) {
      const { value, done } = await reader.read();
      if (done) break;
      texto += dec.decode(value, { stream: true });
    }
    ctrl.abort();
    return [...texto.matchAll(/^event: (\w+)$/gm)].map((m) => m[1]!);
  }, `/api/quedadas/${encodeURIComponent(id)}/eventos`);
}

const idDeUrl = (url: string) => /\/mesa\/([^/]+)\/?$/.exec(new URL(url).pathname)?.[1] ?? '';

test('nueva quedada: elegir 2 agentes, empezar y seguir la mesa hasta el billete sin recargar', async ({ page }) => {
  const errores: string[] = [];
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  page.on('pageerror', (e) => errores.push(e.message));

  await page.goto('/nueva/');
  await expect(page.getByRole('heading', { level: 1, name: 'Nueva quedada' })).toBeVisible();
  const casillas = page.getByRole('checkbox');
  // Las 4 de ejemplo van primero; tests/e2e/agentes.spec.ts, en paralelo, puede tener agentes propios creados.
  await expect(casillas.nth(3)).toBeVisible();
  expect(await casillas.count()).toBeGreaterThanOrEqual(4);
  // El primer fin de semana viene marcado.
  await expect(page.getByRole('radio').first()).toBeChecked();

  const empezar = page.getByRole('button', { name: 'Empezar' });
  await expect(empezar).toHaveAttribute('aria-disabled', 'true');
  await casillas.nth(0).check();
  await expect(page.getByText('Elige 2 o 3 agentes (llevas 1)')).toBeVisible();
  await casillas.nth(1).check();
  await expect(page.getByText('2 de 3 elegidos')).toBeVisible();
  await expect(empezar).toHaveAttribute('aria-disabled', 'false');

  await empezar.click();
  await page.waitForURL(/\/mesa\/[^/]+\/$/);
  const id = idDeUrl(page.url());
  expect(id).not.toBe('');

  // A partir de aquí, sin recargar: lo que llega, llega por SSE. Una marca en window solo se pierde si la
  // página se recarga (framenavigated no vale: también salta con el replaceState del router de Next).
  await page.evaluate(() => ((window as unknown as { __sinRecarga: boolean }).__sinRecarga = true));

  // Los mensajes aparecen de uno en uno: se ve crecer la cuenta de burbujas.
  const vistas = new Set<number>();
  const limite = Date.now() + NEGOCIACION_MS;
  while (Date.now() < limite && !(await billete(page).count())) {
    vistas.add(await burbujas(page).count());
    await page.waitForTimeout(150);
  }
  expect([...vistas].filter((n) => n > 0).length, `cuentas vistas: ${[...vistas].join(', ')}`).toBeGreaterThanOrEqual(3);

  await expect(billete(page)).toBeVisible({ timeout: NEGOCIACION_MS });
  await expect(billete(page)).toContainText(/ACUERDO|ELEGIDO POR VOTACIÓN/);
  expect(await page.evaluate(() => (window as unknown as { __sinRecarga?: boolean }).__sinRecarga)).toBe(true);

  // El moderador no es una burbuja: rótulo en <p> con otra tipografía (mono) y otro fondo.
  const rotulo = page.locator('.sf-hilo > p.sf-rotulo').first();
  await expect(rotulo).toBeVisible();
  const estilo = (sel: string) =>
    page.locator(sel).first().evaluate((el) => {
      const cs = getComputedStyle(el);
      return { fuente: cs.fontFamily, fondo: cs.backgroundColor, alinea: cs.textAlign };
    });
  const deRotulo = await estilo('.sf-hilo > p.sf-rotulo');
  const deBurbuja = await estilo('article.sf-burbuja .sf-burbuja__cuerpo');
  expect(deRotulo.fuente).not.toBe(deBurbuja.fuente);
  expect(deRotulo.fondo).not.toBe(deBurbuja.fondo);
  expect(deRotulo.alinea).toBe('center');

  expect(errores).toEqual([]);
});

test('reconexión: sin red a mitad de la negociación, aviso «Reconectando…» y ningún mensaje duplicado', async ({ page, context }) => {
  const res = await page.request.post('/api/quedadas/rapida');
  expect(res.status()).toBe(201);
  const { id } = (await res.json()) as { id: string };

  await page.goto(`/mesa/${id}/`);
  await expect(burbujas(page).nth(1)).toBeVisible({ timeout: NEGOCIACION_MS });

  const aviso = page.getByText('Reconectando… no te perderás nada', { exact: false });
  await context.setOffline(true);
  await expect(aviso).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1500);
  await context.setOffline(false);
  await expect(aviso).toBeHidden({ timeout: 30_000 });

  await expect(billete(page)).toBeVisible({ timeout: NEGOCIACION_MS });

  const tipos = await tiposDeEventos(page, id);
  const agentes = tipos.filter((t) => t === 'agente').length;
  expect(agentes).toBeGreaterThan(0);
  await expect(burbujas(page)).toHaveCount(agentes);
  // Cada burbuja lleva el seq de su evento en el id del nombre: ninguno repetido.
  const ids = await page.locator('article.sf-burbuja').evaluateAll((els) => els.map((e) => e.getAttribute('aria-labelledby')));
  expect(new Set(ids).size).toBe(ids.length);
});

test('a 360 px la barra de /nueva/ va en una fila y no tapa la leyenda del fin de semana ni los chips', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto('/nueva/');
  await expect(page.getByRole('checkbox').first()).toBeVisible();

  const barra = page.locator('.sf-barra');
  const empezar = page.getByRole('button', { name: 'Empezar' });
  const contador = page.locator('#nueva-contador');
  const cajaBarra = (await barra.boundingBox())!;
  const cajaBoton = (await empezar.boundingBox())!;
  const cajaContador = (await contador.boundingBox())!;
  // Una fila: el contador y «Empezar» comparten franja y la barra mide poco más que el botón.
  expect(cajaContador.y, 'contador en la misma fila que «Empezar»').toBeLessThan(cajaBoton.y + cajaBoton.height);
  expect(cajaBoton.y, '«Empezar» en la misma fila que el contador').toBeLessThan(cajaContador.y + cajaContador.height);
  expect(cajaBarra.height, `alto de la barra ${cajaBarra.height}`).toBeLessThan(cajaBoton.height * 1.6);

  // El foco por teclado en los chips los deja por encima de la barra, con la leyenda visible.
  const radios = page.getByRole('radio');
  for (let i = 0; i < (await radios.count()); i++) {
    await radios.nth(i).focus();
    const tope = (await barra.boundingBox())!.y;
    const chip = (await page.locator('.sf-chip').nth(i).boundingBox())!;
    expect(chip.y + chip.height, `chip ${i} bajo la barra`).toBeLessThanOrEqual(tope);
  }
  await radios.first().focus();
  const leyenda = (await page.getByText('¿Qué fin de semana?').boundingBox())!;
  expect(leyenda.y).toBeGreaterThanOrEqual(0);
  expect(leyenda.y + leyenda.height).toBeLessThanOrEqual((await barra.boundingBox())!.y);
});

for (const ancho of [320, 360, 1280, 1440]) {
  test(`sin scroll horizontal a ${ancho} px, botones de 44 × 44 px y cuerpo de 16 px en /nueva/ y la mesa`, async ({ page }) => {
    await page.setViewportSize({ width: ancho, height: 900 });
    const res = await page.request.post('/api/quedadas/rapida');
    const { id } = (await res.json()) as { id: string };

    for (const ruta of ['/nueva/', `/mesa/${id}/`]) {
      await page.goto(ruta);
      if (ruta === '/nueva/') await expect(page.getByRole('checkbox').first()).toBeVisible();
      else await expect(billete(page)).toBeVisible({ timeout: NEGOCIACION_MS });

      const medida = await page.evaluate(() => {
        const doc = document.documentElement;
        // Objetivos táctiles: botones, enlaces con aspecto de botón, el «Ver su propuesta» de cada burbuja y
        // los enlaces del billete.
        const botones = [...document.querySelectorAll<HTMLElement>('main button, main a.sf-enlace-boton, main summary, main .sf-billete__pie a')]
          .filter((b) => b.offsetParent !== null)
          .map((b) => {
            const r = b.getBoundingClientRect();
            return { texto: b.textContent?.trim() ?? '', ancho: r.width, alto: r.height };
          });
        return {
          scroll: doc.scrollWidth,
          visible: doc.clientWidth,
          botones,
          cuerpo: parseFloat(getComputedStyle(document.body).fontSize),
        };
      });
      expect(medida.scroll, `${ruta}: scrollWidth ${medida.scroll} > clientWidth ${medida.visible}`).toBeLessThanOrEqual(medida.visible);
      expect(medida.cuerpo, `${ruta}: cuerpo`).toBeGreaterThanOrEqual(16);
      expect(medida.botones.length, `${ruta}: sin objetivos táctiles visibles`).toBeGreaterThan(0);
      for (const b of medida.botones) {
        expect(b.ancho, `${ruta}: «${b.texto}» de ancho`).toBeGreaterThanOrEqual(44);
        expect(b.alto, `${ruta}: «${b.texto}» de alto`).toBeGreaterThanOrEqual(44);
      }
    }
  });
}

test.describe('Quedada rápida en la portada', () => {
  const ERROR_RAPIDA = 'No hemos podido empezar la quedada. Prueba otra vez.';

  test('«Quedada rápida» lleva a la mesa y «Crear una quedada» a /nueva/', async ({ page }) => {
    const errores: string[] = [];
    page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
    page.on('pageerror', (e) => errores.push(e.message));

    for (const tam of [
      { width: 360, height: 800 },
      { width: 1280, height: 800 },
    ]) {
      await page.setViewportSize(tam);
      await page.goto('/');
      for (const nombre of ['Quedada rápida', 'Crear una quedada']) {
        const caja = await page.getByText(nombre, { exact: true }).boundingBox();
        expect(caja, `${nombre} a ${tam.width} px`).not.toBeNull();
        expect(caja!.width).toBeGreaterThanOrEqual(44);
        expect(caja!.height).toBeGreaterThanOrEqual(44);
      }
    }

    await expect(page.getByRole('link', { name: 'Crear una quedada' })).toHaveAttribute('href', '/nueva/');

    // Teclado: Tab llega a «Quedada rápida», después a «Crear una quedada», con el foco visible.
    await page.goto('/');
    const rapida = page.getByRole('button', { name: 'Quedada rápida' });
    const crear = page.getByRole('link', { name: 'Crear una quedada' });
    for (let i = 0; i < 20 && !(await rapida.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(rapida).toBeFocused();
    expect(await rapida.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');
    await page.keyboard.press('Tab');
    await expect(crear).toBeFocused();
    expect(await crear.evaluate((el) => getComputedStyle(el).outlineStyle)).not.toBe('none');

    await rapida.click();
    await page.waitForURL(/\/mesa\/[^/]+\/$/);
    await expect(billete(page)).toContainText(/ACUERDO|ELEGIDO POR VOTACIÓN/, { timeout: NEGOCIACION_MS });
    expect(errores).toEqual([]);
  });

  test('si falla, el aviso sale bajo el botón y otro clic funciona', async ({ page }) => {
    await page.goto('/');
    await page.route('**/api/quedadas/rapida', (r) => r.fulfill({ status: 500 }));
    const boton = page.getByRole('button', { name: 'Quedada rápida' });
    await boton.click();
    const aviso = page.getByRole('alert').filter({ hasText: ERROR_RAPIDA });
    await expect(aviso).toBeVisible();
    expect((await aviso.boundingBox())!.y).toBeGreaterThan((await boton.boundingBox())!.y);
    expect(new URL(page.url()).pathname).toBe('/');
    await expect(boton).not.toHaveAttribute('aria-busy', 'true');

    await page.unroute('**/api/quedadas/rapida');
    await boton.click();
    await page.waitForURL(/\/mesa\/[^/]+\/$/);
  });
});
