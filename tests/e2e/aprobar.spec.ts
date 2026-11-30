import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

/**
 * `pnpm exec playwright test tests/e2e/aprobar.spec.ts`: aprobar el plan con el enlace de un agente
 * (/aprobar/<id>#t=<token>), aprobar desde la mesa y el enlace no válido (ADR 0004). Mismo ritmo que
 * tests/e2e/mesa.spec.ts: la negociación va a su paso por defecto, así que los timeouts son amplios.
 * Necesita MESA_APRUEBA ≠ off (por defecto «on») y los agentes locales de la quedada rápida.
 */
const NEGOCIACION_MS = 60_000;
test.setTimeout(120_000);

const billete = (page: Page) => page.locator('article.sf-billete:not(.sf-billete--roto)');
const INVALIDO = 'Este enlace no vale: está caducado o mal copiado. Pide uno nuevo a quien organiza.';

/** Errores de consola y de página. El 401 de un enlace no válido es la respuesta esperada, no un fallo. */
function vigilarConsola(page: Page, permitir: RegExp[] = []) {
  const errores: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error' && !permitir.some((r) => r.test(m.text()))) errores.push(m.text());
  });
  page.on('pageerror', (e) => errores.push(e.message));
  return errores;
}

async function quedadaRapida(page: Page): Promise<string> {
  const res = await page.request.post('/api/quedadas/rapida');
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

/** Abre la mesa y espera al billete con la aprobación pendiente. */
async function hastaElPlan(page: Page, id: string) {
  await page.goto(`/mesa/${id}/`);
  await expect(billete(page)).toBeVisible({ timeout: NEGOCIACION_MS });
  await expect(page.locator('.sf-aprobacion')).toBeVisible({ timeout: NEGOCIACION_MS });
}

/** Texto del SSE de la quedada (desde el principio). El flujo no se cierra solo: se lee un rato y se corta. */
async function textoDeEventos(page: Page, id: string): Promise<string> {
  return page.evaluate(async (url) => {
    const ctrl = new AbortController();
    const res = await fetch(url, { signal: ctrl.signal });
    const reader = res.body!.getReader();
    const dec = new TextDecoder();
    let texto = '';
    const limite = Date.now() + 3_000;
    const corte = setTimeout(() => ctrl.abort(), 3_000);
    try {
      while (Date.now() < limite) {
        const { value, done } = await reader.read();
        if (done) break;
        texto += dec.decode(value, { stream: true });
      }
    } catch {
      // Cortado por el AbortController: ya está todo lo guardado.
    }
    clearTimeout(corte);
    return texto;
  }, `/api/quedadas/${encodeURIComponent(id)}/eventos`);
}

test('aprobar con enlace', async ({ page }) => {
  const errores = vigilarConsola(page);
  const id = await quedadaRapida(page);
  await hastaElPlan(page, id);
  const nombrePlan = (await billete(page).locator('h2').textContent())?.trim() ?? '';

  const res = await page.request.post(`/api/quedadas/${id}/enlaces`);
  expect(res.ok()).toBe(true);
  const { enlaces } = (await res.json()) as { enlaces: { agente_id: string; nombre: string; url: string }[] };
  const enlace = enlaces.find((e) => e.agente_id === 'marcos') ?? enlaces[0]!;
  const token = enlace.url.split('#t=')[1]!;
  expect(token).toMatch(/^[A-Za-z0-9_-]+$/);

  const urls: string[] = [];
  page.on('request', (r) => urls.push(r.url()));
  await page.goto(`/aprobar/${id}#t=${token}`);
  await expect(page.getByRole('heading', { level: 1, name: `Votas por ${enlace.nombre}` })).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  await expect(billete(page)).toBeVisible();
  await expect(billete(page)).toContainText(nombrePlan);
  await expect(page.locator('nav')).toBeHidden();

  // «No me vale» sin motivo no se envía; con «Es muy caro» y un comentario, sí.
  await page.getByRole('button', { name: 'No me vale', exact: true }).click();
  await page.getByRole('button', { name: 'Enviar «No me vale»' }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Marca al menos un motivo.' })).toBeVisible();
  await page.getByLabel('Es muy caro').check();
  const comentario = 'Con 10 € llego, de verdad.';
  await page.getByLabel('Comentario (opcional)').fill(comentario);
  await page.getByRole('button', { name: 'Enviar «No me vale»' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Hecho' })).toContainText('Hecho. Tu voto: no me vale');
  for (const u of urls) expect(u, u).not.toContain(token);

  // La mesa renegocia: el billete nuevo lleva una reapertura y la tarjeta del agente, su temporal.
  await page.goto(`/mesa/${id}/`);
  await expect(page.getByText('Reaperturas: 1 de 2')).toBeVisible({ timeout: NEGOCIACION_MS });
  await expect(billete(page)).toBeVisible();
  const tarjeta = page.locator('li.sf-aprobacion__voto').filter({ hasText: enlace.nombre });
  await expect(tarjeta).toContainText(/Hoy: máx\. \d+(,\d+)? €/);

  const eventos = await textoDeEventos(page, id);
  expect(eventos).toContain('event: reapertura');
  expect(eventos).not.toContain(token);
  expect(eventos).not.toContain(comentario);
  for (const u of urls) expect(u, u).not.toContain(token);
  expect(errores).toEqual([]);
});

test('aprobar desde la mesa', async ({ page, context, baseURL }) => {
  const errores = vigilarConsola(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: baseURL });
  const id = await quedadaRapida(page);
  await hastaElPlan(page, id);

  const meVale = page.locator('.sf-aprobacion').getByRole('button', { name: 'Me vale', exact: true });
  await expect(meVale.first()).toBeVisible();
  const total = await meVale.count();
  expect(total).toBeGreaterThan(1);
  // Cada voto llega por SSE: la tarjeta pasa a «Ha aprobado» y pierde sus botones.
  for (let quedan = total; quedan > 0; quedan--) {
    await meVale.first().click();
    await expect(meVale).toHaveCount(quedan - 1, { timeout: 10_000 });
  }

  const copiar = page.getByRole('button', { name: 'Copiar para WhatsApp' });
  const calendario = page.getByRole('link', { name: 'Añadir al calendario' });
  await expect(copiar).toBeVisible({ timeout: 10_000 });
  await expect(calendario).toBeVisible();

  const [descarga] = await Promise.all([page.waitForEvent('download'), calendario.click()]);
  expect(descarga.suggestedFilename()).toBe('quedada.ics');
  expect(readFileSync((await descarga.path())!, 'utf8').startsWith('BEGIN:VCALENDAR')).toBe(true);

  await copiar.click();
  await expect(page.getByText('Copiado, pégalo en el grupo')).toBeVisible();
  const esperado = await (await page.request.get(`/api/quedadas/${id}/texto`)).text();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(esperado);
  expect(errores).toEqual([]);
});

test('enlace no válido', async ({ page }) => {
  const errores = vigilarConsola(page, [/status of 401/]);
  const id = await quedadaRapida(page);
  await page.goto(`/aprobar/${id}#t=mal`);
  await expect(page.getByText(INVALIDO)).toBeVisible();
  expect(new URL(page.url()).hash).toBe('');
  await expect(billete(page)).toHaveCount(0);
  await expect(page.getByText(/Votas por/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: /Me vale|No me vale/ })).toHaveCount(0);
  expect(errores).toEqual([]);
});
