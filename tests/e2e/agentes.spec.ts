import { expect, test, type APIRequestContext, type Page } from '@playwright/test';

/**
 * `pnpm e2e`: «Mis agentes» y «Crear agente» (docs/design/screens.yaml, /agentes/ y /agentes/nuevo/).
 * Cada caso crea sus agentes con un nombre único (DATA_DIR=data/e2e se conserva entre ejecuciones) y no
 * depende del orden. Los agentes de ejemplo que se tocan se restauran al acabar.
 */
test.setTimeout(90_000);

const unico = (base: string) => `${base} ${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 100)}`;

interface Agente {
  id: string;
  nombre: string;
  origen: string;
}
const listar = async (r: APIRequestContext) => ((await (await r.get('/api/agentes')).json()) as { agentes: Agente[] }).agentes;

/** Crea un agente propio por la API (copia de Lucía con otro nombre) y devuelve su id. */
async function crearPorApi(r: APIRequestContext, nombre: string): Promise<string> {
  const { plantillas } = (await (await r.get('/api/plantillas')).json()) as {
    plantillas: { id: string; personalidad: Record<string, unknown>; preferencias: Record<string, unknown> }[];
  };
  const l = plantillas.find((p) => p.id === 'lucia')!;
  const res = await r.post('/api/agentes', { data: { plantilla: 'lucia', personalidad: { ...l.personalidad, nombre, avatar: 'propio' }, preferencias: l.preferencias } });
  expect(res.status()).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

// Al acabar, fuera los agentes propios: data/e2e es solo de los e2e y tests/e2e/mesa.spec.ts cuenta 4 agentes
// en «Nueva quedada». Las quedadas que los usaron no cambian (persona congelada).
test.afterAll(async ({ request }) => {
  for (const a of await listar(request)) if (a.origen === 'propio') await request.delete(`/api/agentes/${encodeURIComponent(a.id)}`);
});

const tarjeta = (page: Page, nombre: string) => page.locator('article.sf-persona').filter({ has: page.getByRole('heading', { name: nombre, exact: true }) });

test('(1) crear desde «Lucía la entusiasta» cambiando solo 3 campos; sale como «Tuyo» y en Nueva quedada', async ({ page }) => {
  const nombre = unico('Pepa');
  let interacciones = 0;
  const paso = async (f: () => Promise<unknown>) => {
    interacciones++;
    await f();
  };

  await page.goto('/agentes/nuevo/');
  await expect(page.getByRole('heading', { level: 1, name: 'Crear agente' })).toBeVisible();
  await paso(() => page.getByRole('radio', { name: /Lucía la entusiasta/ }).check());
  await paso(() => page.getByRole('button', { name: 'Continuar' }).click());
  await expect(page.getByRole('heading', { level: 2, name: /Paso 2 de 2/ })).toBeVisible();

  // Solo 3 campos a la vista; el resto, plegado en «Más ajustes».
  await expect(page.getByLabel('Nombre')).toHaveValue('Lucía');
  await expect(page.getByLabel('Terquedad (de 1 a 5)')).toBeHidden();
  await paso(() => page.getByLabel('Nombre').fill(nombre));
  await paso(() => page.getByLabel('Presupuesto máximo (€)').fill('22'));
  await paso(() => page.getByLabel('Añadir línea roja').selectOption({ label: 'Sin un tipo de plan' }));
  await paso(() => page.getByLabel('Tipo de plan').selectOption('museo'));
  await paso(() => page.getByRole('button', { name: 'Añadir', exact: true }).click());
  await expect(page.getByText('Sin museo', { exact: true })).toBeVisible();
  await paso(() => page.getByRole('button', { name: 'Guardar', exact: true }).click());

  await page.waitForURL(/\/agentes\/$/);
  await page.reload();
  const t = tarjeta(page, nombre);
  await expect(t).toBeVisible();
  await expect(t).toContainText('Tuyo');
  await expect(t).toContainText('Hasta 22 €');
  await expect(t).toContainText('sin museo');
  test.info().annotations.push({ type: 'interacciones', description: `crear agente desde plantilla: ${interacciones} interacciones` });

  await page.goto('/nueva/');
  await expect(page.getByRole('checkbox', { name: new RegExp(nombre) })).toBeVisible();
});

test('(2) errores por campo: nada se guarda y el foco va al primer error', async ({ page, request }) => {
  const antes = (await listar(request)).length;
  await page.goto('/agentes/nuevo/');
  await page.getByRole('radio', { name: /En blanco/ }).check();
  await page.getByRole('button', { name: 'Continuar' }).click();
  await expect(page.getByRole('heading', { level: 2, name: 'Personalidad' })).toBeVisible();
  await expect(page.getByRole('heading', { level: 2, name: 'Preferencias' })).toBeVisible();

  const nombre = page.locator('#fa-personalidad-nombre');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  await expect(page.locator('#fa-personalidad-nombre-error')).toHaveText(/El nombre es obligatorio\./);
  await expect(nombre).toHaveAttribute('aria-invalid', 'true');
  await expect(nombre).toBeFocused();

  await nombre.fill(unico('Sin guardar'));
  await expect(nombre).toHaveAttribute('aria-invalid', 'false');
  await page.locator('#fa-personalidad-terquedad').fill('7');
  await page.locator('#fa-preferencias-presupuesto_max').fill('-1');
  await page.locator('#fa-preferencias-franjas-sabado-0-desde').fill('18:00');
  await page.locator('#fa-preferencias-franjas-sabado-0-hasta').fill('10:00');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();

  await expect(page.locator('#fa-personalidad-terquedad-error')).toHaveText(/La terquedad va de 1 a 5\./);
  await expect(page.locator('#fa-preferencias-presupuesto_max-error')).toHaveText(/El presupuesto no puede ser negativo\./);
  await expect(page.locator('#fa-preferencias-franjas-sabado-0-hasta-error')).toHaveText(/La franja acaba antes de empezar: revisa la hora de fin\./);
  // El primero en el orden del formulario: la terquedad (Personalidad va antes que Preferencias).
  await expect(page.locator('#fa-personalidad-terquedad')).toBeFocused();
  await expect(page).toHaveURL(/\/agentes\/nuevo\/$/);
  expect((await listar(request)).length).toBe(antes);
});

test('(3) editar un propio, restaurar uno de ejemplo y borrar con el diálogo', async ({ page, request }) => {
  const nombre = unico('Toni');
  const id = await crearPorApi(request, nombre);

  // Editar un propio y que persista.
  await page.goto(`/agentes/${id}/`);
  await expect(page.getByLabel('Nombre')).toHaveValue(nombre);
  const nuevo = `${nombre} bis`;
  await page.getByLabel('Nombre').fill(nuevo);
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Nombre')).toHaveValue(nuevo);
  await expect(page.getByRole('button', { name: 'Restaurar original' })).toHaveCount(0);

  // Editar uno de ejemplo y «Restaurar original».
  await page.goto('/agentes/marcos/');
  await expect(page.getByLabel('Presupuesto máximo (€)')).toHaveValue('25');
  await page.getByLabel('Presupuesto máximo (€)').fill('99');
  await page.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Guardado' })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel('Presupuesto máximo (€)')).toHaveValue('99');
  await expect(page.getByRole('button', { name: /^Borrar/ })).toHaveCount(0);
  await page.getByRole('button', { name: 'Restaurar original' }).click();
  await expect(page.getByText('Restaurado: Marcos vuelve a su versión original.')).toBeVisible();
  await expect(page.getByLabel('Presupuesto máximo (€)')).toHaveValue('25');

  // Borrar desde «Mis agentes»: Cancelar no borra, Esc cierra y confirmar sí.
  await page.goto('/agentes/');
  const t = tarjeta(page, nuevo);
  await expect(t).toBeVisible();
  for (const ejemplo of ['Lucía', 'Marcos', 'Ana', 'Dani']) await expect(tarjeta(page, ejemplo).getByRole('button', { name: /Borrar/ })).toHaveCount(0);
  const borrar = t.getByRole('button', { name: /^Borrar/ });
  const dialogo = page.getByRole('dialog');

  await borrar.click();
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText(`¿Borrar a ${nuevo}?`);
  await expect(dialogo).toContainText('Las quedadas pasadas no cambian.');
  await dialogo.getByRole('button', { name: 'Cancelar' }).click();
  await expect(dialogo).toBeHidden();
  await expect(t).toBeVisible();

  await borrar.click();
  await expect(dialogo).toBeVisible();
  await expect(dialogo.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialogo).toBeHidden();
  await expect(borrar).toBeFocused();
  await expect(t).toBeVisible();

  await borrar.click();
  await dialogo.getByRole('button', { name: 'Borrar', exact: true }).click();
  await expect(t).toHaveCount(0);
  await expect(page.getByText(`Borrado: ${nuevo}.`)).toBeVisible();
  expect((await request.get(`/api/agentes/${id}`)).status()).toBe(404);
});

test('(4) una quedada empezada con un agente propio no cambia al editarlo ni al borrarlo', async ({ page, request }) => {
  const nombre = unico('Rosa');
  const id = await crearPorApi(request, nombre);
  const { fines } = (await (await request.get('/api/quedadas/fines')).json()) as { fines: string[] };
  const res = await request.post('/api/quedadas', { data: { agentes: [id, 'marcos'], sabado: fines[0] } });
  expect(res.status()).toBe(201);
  const q = ((await res.json()) as { id: string }).id;

  await page.goto(`/mesa/${q}/`);
  await expect(page.getByText(nombre).first()).toBeVisible({ timeout: 30_000 });

  const otro = `${nombre} editada`;
  const { personalidad, preferencias } = (await (await request.get(`/api/agentes/${id}`)).json()) as { personalidad: Record<string, unknown>; preferencias: unknown };
  expect((await request.put(`/api/agentes/${id}`, { data: { personalidad: { ...personalidad, nombre: otro }, preferencias } })).status()).toBe(200);
  await page.reload();
  await expect(page.getByText(nombre).first()).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText(otro)).toHaveCount(0);

  expect((await request.delete(`/api/agentes/${id}`)).status()).toBe(204);
  await page.reload();
  await expect(page.getByText(nombre).first()).toBeVisible({ timeout: 30_000 });
  const vista = (await (await request.get(`/api/quedadas/${q}`)).json()) as { participantes: { agente_id: string; nombre: string }[] };
  expect(vista.participantes.find((p) => p.agente_id === id)?.nombre).toBe(nombre);
});

for (const ancho of [320, 360, 1440]) {
  test(`(5) sin scroll horizontal a ${ancho} px y controles de ≥ 44×44 px`, async ({ page, request }) => {
    await crearPorApi(request, unico('Ancho'));
    await page.setViewportSize({ width: ancho, height: 900 });
    for (const ruta of ['/agentes/', '/agentes/nuevo/']) {
      await page.goto(ruta);
      await expect(page.locator(ruta === '/agentes/' ? 'article.sf-persona' : 'label.sf-plantilla').first()).toBeVisible();
      // Los avatares (lazy) ya están: la página no cambia de ancho después.
      await expect(page.locator('main .sf-esqueleto--avatar')).toHaveCount(0);
      const { scroll, client } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(scroll, `${ruta} a ${ancho} px`).toBeLessThanOrEqual(client);

      const controles = page.locator('main button, a.sf-enlace-boton, article.sf-persona a, label.sf-plantilla');
      const n = await controles.count();
      expect(n).toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        const c = controles.nth(i);
        if (!(await c.isVisible())) continue;
        const caja = (await c.boundingBox())!;
        const nombre = (await c.innerText()).trim().slice(0, 30);
        expect(caja.width, `${ruta} ${ancho} px: ancho de «${nombre}»`).toBeGreaterThanOrEqual(44);
        expect(caja.height, `${ruta} ${ancho} px: alto de «${nombre}»`).toBeGreaterThanOrEqual(44);
      }
    }
  });
}

test('(6) teclado: flechas y Enter en el paso 1; «Más ajustes» con Enter, chips con Espacio y Enter guarda', async ({ page }) => {
  await page.goto('/agentes/nuevo/');
  const radios = page.getByRole('radio');
  await expect(radios).toHaveCount(5);
  await expect(radios.nth(0)).toBeChecked();
  await radios.nth(0).focus();
  await page.keyboard.press('ArrowDown');
  await expect(radios.nth(1)).toBeChecked();
  await expect(radios.nth(1)).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(radios.nth(0)).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 2, name: /Paso 2 de 2/ })).toBeFocused();
  await expect(page.getByLabel('Nombre')).toBeVisible();

  // Tab desde el título: los 3 campos van primero.
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Nombre')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Presupuesto máximo (€)')).toBeFocused();

  const ajustes = page.locator('details.sf-ajustes');
  await expect(ajustes).not.toHaveAttribute('open', '');
  await page.locator('details.sf-ajustes > summary').focus();
  await page.keyboard.press('Enter');
  await expect(ajustes).toHaveAttribute('open', '');

  const quitar = page.getByRole('button', { name: 'Quitar Sin coche' });
  await quitar.focus();
  await page.keyboard.press(' ');
  await expect(quitar).toHaveCount(0);

  const nombre = unico('Teclado');
  await page.getByLabel('Nombre').fill(nombre);
  await page.getByLabel('Nombre').press('Enter');
  await page.waitForURL(/\/agentes\/$/);
  await expect(tarjeta(page, nombre)).toBeVisible();
  await expect(tarjeta(page, nombre)).not.toContainText('sin coche');
});
