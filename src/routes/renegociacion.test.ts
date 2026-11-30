import { describe, expect, it, vi } from 'vitest';
import { cargarCatalogo } from '../contenido/cargar.js';
import { crearQuedada, eventosDesde, leerQuedada } from '../quedadas/repo.js';
import { testApp } from '../testing.js';
import { esperarNegociacion, lanzarNegociacion } from './quedadas.js';

vi.setConfig({ testTimeout: 30_000 });

const CATALOGO = cargarCatalogo();
const AHORA = new Date('2026-01-01T10:00:00Z');

/**
 * Con pausa entre eventos (TURNO_PAUSA_MS > 0, como en `pnpm start`), `negociar` aún espera la pausa tras el
 * último `cierre` antes de terminar. Un «no me vale» en esa ventana tiene que renegociar igual: antes,
 * lanzarNegociacion devolvía la negociación vieja aún en curso y la quedada se quedaba en `negociando`.
 */
describe('renegociación tras un «no» justo después del cierre', () => {
  it('el «no» que llega durante la pausa final de la negociación anterior renegocia igualmente', async () => {
    const t = testApp({ now: () => AHORA, config: { turnoPausaMs: 15 } });
    const id = 'reneg1';
    crearQuedada(t.deps.db, { id, sabado: '2026-01-03', semilla: 42, maxRondas: 6, rapida: true, now: AHORA, participantes: ['lucia', 'marcos', 'dani'] });
    const fetch = (req: Request) => t.app.fetch(req);
    const primera = lanzarNegociacion(t.deps, fetch, CATALOGO, id);

    // En cuanto la quedada espera votos (el `cierre` ya está emitido, la pausa final sigue en marcha)…
    let terminada = false;
    void primera.then(() => (terminada = true));
    while (leerQuedada(t.deps.db, id)!.estado !== 'esperando_aprobaciones') await new Promise((ok) => setTimeout(ok, 1));
    expect(terminada).toBe(false);

    // …un «no» desde la mesa reabre.
    const res = await t.app.request(`/api/quedadas/${id}/votos`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ agente_id: 'marcos', decision: 'no', motivos: ['muy_caro'] }),
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ estado: 'negociando', reabre: true });

    await esperarNegociacion(t.deps, id);
    const q = leerQuedada(t.deps.db, id)!;
    expect(q.estado).not.toBe('negociando');
    const evs = eventosDesde(t.deps.db, id, 0);
    const reapertura = evs.findIndex((e) => e.tipo === 'reapertura');
    expect(reapertura).toBeGreaterThan(0);
    // Tras la reapertura hay una negociación nueva que acaba en `cierre`.
    expect(evs.slice(reapertura + 1).some((e) => e.tipo === 'moderador')).toBe(true);
    expect(evs.at(-1)!.tipo).toBe('cierre');
  });
});
