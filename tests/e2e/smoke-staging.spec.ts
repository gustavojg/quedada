import { expect, test } from '@playwright/test';

/**
 * Smoke de staging (`pnpm e2e` contra `pnpm start`): endpoints de la API, card A2A, shells y quedada rápida.
 * Solo usa `request`, sin navegador. Los timeouts son topes de espera, no umbrales de rendimiento.
 */
const MIN_AGENTES = 4;

test.describe('smoke staging', () => {
  test('GET /api/agentes', async ({ request }) => {
    const res = await request.get('/api/agentes');
    expect(res.status()).toBe(200);
    const { agentes } = (await res.json()) as { agentes: Record<string, unknown>[] };
    expect(agentes.length).toBeGreaterThanOrEqual(MIN_AGENTES);
    for (const a of agentes) {
      for (const k of ['id', 'nombre', 'avatar', 'color', 'tono', 'origen', 'resumen']) expect(a[k], k).toBeTruthy();
    }
  });

  test('GET /api/plantillas', async ({ request }) => {
    const res = await request.get('/api/plantillas');
    expect(res.status()).toBe(200);
    const { plantillas } = (await res.json()) as { plantillas: Record<string, unknown>[] };
    expect(plantillas.length).toBeGreaterThan(0);
    for (const p of plantillas) {
      expect(p.id).toBeTruthy();
      expect(p.personalidad).toBeTruthy();
      expect(p.preferencias).toBeTruthy();
    }
  });

  test('GET /api/lineas-rojas', async ({ request }) => {
    const res = await request.get('/api/lineas-rojas');
    expect(res.status()).toBe(200);
    const r = (await res.json()) as { tipos: { tipo: string; etiqueta: string }[]; intereses: string[]; tipos_plan: string[] };
    expect(r.tipos.length).toBeGreaterThan(0);
    for (const t of r.tipos) {
      expect(t.tipo).toBeTruthy();
      expect(t.etiqueta).toBeTruthy();
    }
    expect(r.intereses.length).toBeGreaterThan(0);
    expect(r.tipos_plan.length).toBeGreaterThan(0);
  });

  test('GET /api/quedadas devuelve un array', async ({ request }) => {
    const res = await request.get('/api/quedadas');
    expect(res.status()).toBe(200);
    expect(Array.isArray(await res.json())).toBe(true);
  });

  test('GET /api/quedadas/fines', async ({ request }) => {
    const res = await request.get('/api/quedadas/fines');
    expect(res.status()).toBe(200);
    const { fines } = (await res.json()) as { fines: string[] };
    expect(fines).toHaveLength(4);
    for (const f of fines) expect(f).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('card A2A de Lucía: v1.x, negociar-quedada y sin preferencias', async ({ request }) => {
    const res = await request.get('/agents/lucia/.well-known/agent-card.json');
    expect(res.status()).toBe(200);
    const card = (await res.json()) as {
      name: string;
      version: string;
      supportedInterfaces: { protocolVersion: string }[];
      skills: { id: string }[];
    };
    expect(card.name).toBeTruthy();
    expect(card.version).toBeTruthy();
    expect(card.supportedInterfaces[0]?.protocolVersion.startsWith('1.')).toBe(true);
    expect(card.skills.map((s) => s.id)).toContain('negociar-quedada');
    const texto = JSON.stringify(card);
    for (const prohibido of ['lineas_rojas', 'presupuesto', 'terquedad', 'franja', 'preferencias']) {
      expect(texto, prohibido).not.toContain(prohibido);
    }
  });

  for (const ruta of ['/mesa/x/', '/historial/x/', '/aprobar/x/']) {
    test(`shell ${ruta}`, async ({ request }) => {
      const res = await request.get(ruta);
      expect(res.status()).toBe(200);
      expect(res.headers()['content-type']).toContain('text/html');
    });
  }
});

/** Tope de espera (no umbral de rendimiento): con TURNO_PAUSA_MS=400 y 6 rondas la negociación tarda ~10,6 s. */
const POLL_TIMEOUT_MS = 60_000;
const POLL_INTERVALO_MS = 500;
const ESTADO_ESPERADO = 'esperando_aprobaciones';

test('quedada rápida llega a esperando_aprobaciones con plan_final', async ({ request }) => {
  test.setTimeout(90_000);
  const crear = await request.post('/api/quedadas/rapida');
  expect(crear.status()).toBe(201);
  const { id } = (await crear.json()) as { id: unknown };
  expect(typeof id).toBe('string');

  type Q = { estado: string; plan_final: unknown; participantes: unknown[] };
  let ultima: Q | undefined;
  await expect
    .poll(
      async () => {
        const res = await request.get(`/api/quedadas/${id as string}`);
        expect(res.status()).toBe(200);
        ultima = (await res.json()) as Q;
        if (ultima.estado === 'sin_acuerdo' || ultima.estado === 'cancelada') {
          throw new Error(`la quedada terminó en «${ultima.estado}» en vez de ${ESTADO_ESPERADO}`);
        }
        return ultima.estado === ESTADO_ESPERADO && ultima.plan_final !== null;
      },
      { intervals: [POLL_INTERVALO_MS], timeout: POLL_TIMEOUT_MS, message: `la quedada ${id as string} no llegó a ${ESTADO_ESPERADO}` },
    )
    .toBe(true);
  expect(ultima?.participantes.length).toBeGreaterThanOrEqual(2);
});
