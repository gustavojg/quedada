import { randomBytes, randomInt } from 'node:crypto';
import { Hono } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { Fetch } from '../a2a/cliente.js';
import { cargarCatalogo } from '../contenido/cargar.js';
import { crearLogger, type Logger } from '../log.js';
import { proximosFines, sabadoPermitido } from '../motor/calendario.js';
import { crearBus, emitir, type Bus } from '../moderador/bus.js';
import { negociar } from '../moderador/negociacion.js';
import {
  actualizarEstado,
  crearQuedada,
  eventosDesde,
  leerQuedada,
  listarParticipantes,
  quedadasEnEstado,
  type Evento,
} from '../quedadas/repo.js';

/**
 * API de quedadas (ARCHITECTURE §5.1): crear (normal y rápida), leer y seguir la negociación por SSE (ADR 0005).
 * La negociación corre como promesa en el mismo proceso, sin await en la petición. Nunca expone
 * `persona_json`, preferencias, líneas rojas ni tokens.
 */

/** Agentes de la quedada rápida (ARCHITECTURE §4.6). */
export const AGENTES_RAPIDA = ['lucia', 'marcos', 'dani'] as const;

// Un bus y un registro de negociaciones en curso por `deps`: lo comparten las rutas y la reanudación.
const buses = new WeakMap<Deps, Bus>();
const enCurso = new WeakMap<Deps, Map<string, Promise<void>>>();

/** Bus de eventos de esta app (`deps.bus` si se inyecta). */
export function busDe(deps: Deps): Bus {
  if (deps.bus) return deps.bus;
  let b = buses.get(deps);
  if (!b) buses.set(deps, (b = crearBus()));
  return b;
}

const logs = new WeakMap<Deps, Logger>();
function logDe(deps: Deps): Logger {
  if (deps.log) return deps.log;
  let l = logs.get(deps);
  if (!l) logs.set(deps, (l = crearLogger()));
  return l;
}

/** Promesa de la negociación en curso de una quedada (resuelta si no hay ninguna). Nunca rechaza. */
export function esperarNegociacion(deps: Deps, id: string): Promise<void> {
  return enCurso.get(deps)?.get(id) ?? Promise.resolve();
}

/** Lanza `negociar` sin esperar. Si rechaza: aviso sin datos sensibles y la quedada queda `cancelada`. */
function lanzar(deps: Deps, fetch: Fetch, catalogo: ReturnType<typeof cargarCatalogo>, id: string): Promise<void> {
  const q = leerQuedada(deps.db, id);
  if (!q) return Promise.resolve();
  const log = logDe(deps);
  let mapa = enCurso.get(deps);
  if (!mapa) enCurso.set(deps, (mapa = new Map()));
  const yaEnCurso = mapa.get(id);
  if (yaEnCurso) return yaEnCurso;
  const promesa = negociar({
    db: deps.db,
    bus: busDe(deps),
    fetch,
    config: deps.config,
    catalogo,
    now: deps.now,
    log,
    quedadaId: id,
    semilla: q.semilla,
    version: q.version_plan,
  })
    .then(() => undefined)
    .catch(() => {
      // Sin el error: podría llevar contenido de agentes o del secreto.
      log.warn('negociación interrumpida por un error interno; la quedada queda cancelada');
      try {
        const ahora = deps.now().toISOString();
        actualizarEstado(deps.db, id, { estado: 'cancelada', cerrada_el: ahora });
        // El contrato del SSE es que el flujo acaba en `cierre`: sin él, un cliente conectado esperaría siempre.
        // El payload no lleva el error ni nada sensible.
        const maxSeq = eventosDesde(deps.db, id, 0).at(-1)?.seq ?? 0;
        emitir(deps.db, busDe(deps), {
          quedada_id: id,
          seq: maxSeq + 1,
          tipo: 'cierre',
          ronda: 0,
          version_plan: q.version_plan,
          agente_id: null,
          payload: { estado: 'cancelada', motivo: 'error_interno' },
          creado_el: ahora,
        });
      } catch {
        log.warn('no se pudo marcar la quedada como cancelada');
      }
    })
    .finally(() => {
      if (mapa.get(id) === promesa) mapa.delete(id);
    });
  mapa.set(id, promesa);
  return promesa;
}

/**
 * Reanuda al arrancar las quedadas en `negociando` (ADR 0005): relanza `negociar` desde el principio de su
 * versión con su semilla, `max_rondas` y `version_plan`. Por determinismo reproduce los mismos eventos; los ya
 * guardados se ignoran por PK (`ON CONFLICT DO NOTHING`) y solo se publican los nuevos. La promesa resuelve
 * cuando todas terminan (el arranque no la espera) y nunca rechaza.
 */
export async function reanudarNegociaciones(deps: Deps, fetch: Fetch): Promise<void> {
  const ids = quedadasEnEstado(deps.db, 'negociando');
  if (ids.length === 0) return;
  const catalogo = cargarCatalogo(deps.catalogoDir);
  logDe(deps).info(`reanudando ${ids.length} negociación(es) pendiente(s)`);
  await Promise.all(ids.map((id) => lanzar(deps, fetch, catalogo, id)));
}

type ErrorCampo = { campo: string; motivo: string };

const Crear = z.object({
  agentes: z
    .array(z.string().min(1).max(64), { error: 'lista de ids de agente' })
    .min(2, 'elige 2 o 3 agentes')
    .max(3, 'elige 2 o 3 agentes')
    .refine((xs) => new Set(xs).size === xs.length, 'agentes repetidos'),
  sabado: z.string({ error: 'sábado obligatorio (YYYY-MM-DD)' }),
});

export function quedadasRoutes(deps: Deps, fetch: Fetch): Hono {
  const app = new Hono();
  const catalogo = cargarCatalogo(deps.catalogoDir);
  const nuevoId = () => randomBytes(16).toString('base64url');
  // Semilla entera en el rango que admite el Turno A2A (0..0xffffffff).
  const nuevaSemilla = () => randomInt(0, 0x1_0000_0000);

  function empezar(agentes: readonly string[], sabado: string, rapida: boolean): string {
    const id = nuevoId();
    crearQuedada(deps.db, {
      id,
      sabado,
      semilla: nuevaSemilla(),
      maxRondas: deps.config.maxRondas,
      rapida,
      now: deps.now(),
      participantes: [...agentes],
    });
    void lanzar(deps, fetch, catalogo, id);
    return id;
  }

  app.post('/', async (c) => {
    let cuerpo: unknown;
    try {
      cuerpo = await c.req.json();
    } catch {
      return c.json([{ campo: '(cuerpo)', motivo: 'JSON no válido' }] satisfies ErrorCampo[], 422);
    }
    const r = Crear.safeParse(cuerpo);
    if (!r.success) {
      const errores = r.error.issues.map((i) => ({ campo: String(i.path[0] ?? '(cuerpo)'), motivo: i.message }));
      return c.json(errores satisfies ErrorCampo[], 422);
    }
    const errores: ErrorCampo[] = [];
    const existe = deps.db.prepare('SELECT 1 FROM agente WHERE id = ?');
    for (const a of r.data.agentes) if (!existe.get(a)) errores.push({ campo: 'agentes', motivo: `el agente «${a}» no existe` });
    if (!sabadoPermitido(r.data.sabado, deps.now()))
      errores.push({ campo: 'sabado', motivo: 'debe ser un sábado de las próximas 8 semanas' });
    if (errores.length) return c.json(errores, 422);
    return c.json({ id: empezar(r.data.agentes, r.data.sabado, false) }, 201);
  });

  // Antes de /:id.
  app.post('/rapida', (c) => c.json({ id: empezar(AGENTES_RAPIDA, proximosFines(deps.now())[0]!, true) }, 201));

  // Antes de /:id: los 4 próximos sábados para elegir en «Nueva quedada».
  app.get('/fines', (c) => c.json({ fines: proximosFines(deps.now()) }));

  app.get('/:id', (c) => {
    const q = leerQuedada(deps.db, c.req.param('id'));
    if (!q) return c.json({ error: 'not_found' }, 404);
    const participantes = listarParticipantes(deps.db, q.id);
    return c.json({
      id: q.id,
      sabado: q.sabado,
      estado: q.estado,
      motivo_cierre: q.motivo_cierre,
      version_plan: q.version_plan,
      reaperturas: q.reaperturas,
      rapida: q.rapida,
      max_rondas: q.max_rondas,
      plan_final: q.plan_final,
      puede_votar_en_mesa: deps.config.mesaAprueba && participantes.every((p) => p.local),
      participantes: participantes.map((p) => ({
        agente_id: p.agente_id,
        nombre: p.persona.personalidad.nombre,
        avatar: p.persona.personalidad.avatar,
        color: p.persona.personalidad.color,
        orden: p.orden,
        local: p.local,
        temporales: p.temporales,
      })),
    });
  });

  app.get('/:id/eventos', (c) => {
    const id = c.req.param('id');
    if (!leerQuedada(deps.db, id)) return c.json({ error: 'not_found' }, 404);
    // ?desde= manda sobre Last-Event-ID (EventSource no deja fijar cabeceras al reabrir).
    const leer = (v: string | undefined) => (v !== undefined && /^\d{1,15}$/.test(v) ? Number(v) : null);
    const desde = leer(c.req.query('desde')) ?? leer(c.req.header('last-event-id')) ?? 0;
    const bus = busDe(deps);

    return streamSSE(c, async (stream) => {
      // 1) Suscribirse ANTES de leer la BD, con buffer: lo que se emita mientras se reenvía no se pierde.
      const cola: Evento[] = [];
      let despertar: (() => void) | null = null;
      let cerrado = false;
      const desuscribir = bus.suscribir(id, (e) => {
        cola.push(e);
        despertar?.();
      });
      stream.onAbort(() => {
        cerrado = true;
        desuscribir();
        despertar?.();
      });

      let enviado = desde;
      const enviar = async (e: Evento) => {
        // Sin duplicados: lo ya enviado (de la BD o del buffer) se descarta por seq.
        if (e.seq <= enviado) return;
        enviado = e.seq;
        const { quedada_id: _q, ...datos } = e;
        await stream.writeSSE({ id: String(e.seq), event: e.tipo, data: JSON.stringify(datos) });
      };

      try {
        // 2) Reenvío desde la BD.
        for (const e of eventosDesde(deps.db, id, desde)) {
          if (cerrado) return;
          await enviar(e);
        }
        // 3) Directo.
        while (!cerrado) {
          const e = cola.shift();
          if (e) {
            await enviar(e);
            continue;
          }
          await new Promise<void>((ok) => (despertar = ok));
          despertar = null;
        }
      } finally {
        desuscribir();
      }
    });
  });

  return app;
}
