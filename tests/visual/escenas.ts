import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Page } from '@playwright/test';
import type { QuedadaVista } from '../../web/src/lib/api.js';
import { reproducir, type DemoGrabada } from '../../web/src/lib/replay.js';
import type { EventoMesa } from '../../web/src/lib/sse.js';

/**
 * Escenas de las pruebas visuales de la mesa (ADR 0007), a partir de la demo grabada de la portada
 * (`content/demo/ejemplo.json`, forma `DemoGrabada`). `reproducir(…, { velocidad: 0 })` emite todo de forma
 * síncrona: «tras la ronda 2» corta en el primer evento de la ronda 3 y «plan final» lo emite todo.
 * La isla de la mesa recibe esos eventos interceptando GET /api/quedadas/demo-visual y su /eventos.
 */
export const ID = 'demo-visual';
export type Escena = 'tras-ronda-2' | 'plan-final';
export const ESCENAS: readonly Escena[] = ['tras-ronda-2', 'plan-final'];

export function leerDemo(): DemoGrabada {
  return JSON.parse(readFileSync(resolve('content/demo/ejemplo.json'), 'utf8')) as DemoGrabada;
}

export function eventosDe(demo: DemoGrabada, escena: Escena): EventoMesa[] {
  const todos: EventoMesa[] = [];
  reproducir(demo.eventos, (e) => todos.push(e), { velocidad: 0 });
  if (escena === 'plan-final') return todos;
  const corte = todos.findIndex((e) => e.ronda >= 3);
  return corte < 0 ? todos : todos.slice(0, corte);
}

/** Lo que devuelve GET /api/quedadas/demo-visual en cada escena. */
export function quedadaDe(demo: DemoGrabada, escena: Escena): QuedadaVista {
  return {
    id: ID,
    sabado: demo.sabado,
    estado: escena === 'plan-final' ? 'esperando_aprobaciones' : 'negociando',
    motivo_cierre: null,
    version_plan: 0,
    reaperturas: 0,
    rapida: true,
    max_rondas: demo.max_rondas,
    plan_final: null,
    // Sin voto en la mesa: la captura no depende de MESA_APRUEBA.
    puede_votar_en_mesa: false,
    votos: [],
    participantes: demo.participantes.map((p) => ({ ...p, local: true, temporales: [] })),
  };
}

/** Cuerpo SSE (ADR 0005): `event`, `id` y `data` por evento; solo los posteriores a `desde`. */
export function cuerpoSSE(eventos: readonly EventoMesa[], desde = 0): string {
  return eventos
    .filter((e) => e.seq > desde)
    .map((e) => `event: ${e.tipo}\nid: ${e.seq}\ndata: ${JSON.stringify(e)}\n\n`)
    .join('');
}

/**
 * Sirve la escena a la página. El stream es finito: al acabar, web/src/lib/sse.ts reconecta con ?desde= y
 * puede pintar «Reconectando…»; la prueba enmascara `.sf-mesa__conexion`.
 */
export async function servirEscena(page: Page, escena: Escena, demo: DemoGrabada = leerDemo()): Promise<EventoMesa[]> {
  const eventos = eventosDe(demo, escena);
  await page.route(`**/api/quedadas/${ID}`, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(quedadaDe(demo, escena)) }),
  );
  await page.route(`**/api/quedadas/${ID}/eventos**`, (route) => {
    const desde = Number(new URL(route.request().url()).searchParams.get('desde') ?? 0) || 0;
    return route.fulfill({ status: 200, headers: { 'content-type': 'text/event-stream', 'cache-control': 'no-store' }, body: cuerpoSSE(eventos, desde) });
  });
  return eventos;
}
