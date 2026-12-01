import { randomBytes, randomInt } from 'node:crypto';
import { Hono, type Context } from 'hono';
import { streamSSE } from 'hono/streaming';
import { z } from 'zod';
import type { Deps } from '../app.js';
import type { Fetch } from '../a2a/cliente.js';
import { cargarCatalogo } from '../contenido/cargar.js';
import { crearLogger, type Logger } from '../log.js';
import { proximosFines, sabadoPermitido } from '../motor/calendario.js';
import { crearBus, emitir, type Bus } from '../moderador/bus.js';
import { negociar } from '../moderador/negociacion.js';
import type { PlanFinal } from '../../web/src/lib/mesa-estado.js';
import { planIcs } from '../quedadas/ics.js';
import { textoWhatsapp } from '../quedadas/whatsapp.js';
import {
  CuerpoVoto,
  ErrorAprobacion,
  erroresZod,
  generarEnlaces,
  semillaDeVersion,
  votar,
  votosVigentes,
  type PeticionVoto,
} from '../quedadas/aprobacion.js';
import {
  actualizarEstado,
  crearQuedada,
  eventosDesde,
  insertarEvento,
  leerQuedada,
  listarParticipantes,
  listarQuedadas,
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
/** Negociación en curso por quedada, con la versión del plan que negocia. */
const enCurso = new WeakMap<Deps, Map<string, { version: number; promesa: Promise<void> }>>();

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
  return enCurso.get(deps)?.get(id)?.promesa ?? Promise.resolve();
}

/**
 * Lanza `negociar` sin esperar. Si rechaza: aviso sin datos sensibles y la quedada queda `cancelada`.
 * `semilla` sustituye a la de la quedada (reapertura) y no se guarda; sin ella, en una versión > 0 se usa
 * `semillaDeVersion`, la misma que da `votar`, para que la reanudación reproduzca la renegociación.
 */
export function lanzarNegociacion(
  deps: Deps,
  fetch: Fetch,
  catalogo: ReturnType<typeof cargarCatalogo>,
  id: string,
  semilla?: number,
): Promise<void> {
  const q = leerQuedada(deps.db, id);
  if (!q) return Promise.resolve();
  const log = logDe(deps);
  let mapa = enCurso.get(deps);
  if (!mapa) enCurso.set(deps, (mapa = new Map()));
  const previa = mapa.get(id);
  if (previa && previa.version === q.version_plan) return previa.promesa;
  const correr = () =>
    negociar({
      db: deps.db,
      bus: busDe(deps),
      fetch,
      config: deps.config,
      catalogo,
      now: deps.now,
      log,
      quedadaId: id,
      semilla: semilla ?? semillaDeVersion(q.semilla, q.version_plan),
      version: q.version_plan,
    })
      .then(() => undefined)
      .catch(() => {
        // Sin el error: podría llevar contenido de agentes o del secreto.
        log.warn('negociación interrumpida por un error interno; la quedada queda cancelada');
        try {
          const ahora = deps.now().toISOString();
          // El contrato del SSE es que el flujo acaba en `cierre`: sin él, un cliente conectado esperaría siempre.
          // El payload no lleva el error ni nada sensible. Estado, motivo y cierre van en una sola transacción;
          // el bus recibe el evento solo tras el COMMIT.
          const maxSeq = eventosDesde(deps.db, id, 0).at(-1)?.seq ?? 0;
          const cierre: Evento = {
            quedada_id: id,
            seq: maxSeq + 1,
            tipo: 'cierre',
            ronda: 0,
            version_plan: q.version_plan,
            agente_id: null,
            payload: { estado: 'cancelada', motivo: 'error_interno' },
            creado_el: ahora,
          };
          deps.db.exec('BEGIN');
          try {
            actualizarEstado(deps.db, id, { estado: 'cancelada', motivo_cierre: 'error_interno', cerrada_el: ahora });
            insertarEvento(deps.db, cierre);
            deps.db.exec('COMMIT');
          } catch (e) {
            deps.db.exec('ROLLBACK');
            throw e;
          }
          busDe(deps).publicar(cierre);
        } catch {
          log.warn('no se pudo marcar la quedada como cancelada');
        }
      });
  // La negociación de la versión anterior puede seguir viva un momento tras su `cierre` (la pausa del último
  // evento): un «no me vale» en esa ventana no debe perderse, así que la nueva arranca cuando aquella acaba.
  const promesa: Promise<void> = (previa ? previa.promesa.then(correr) : correr()).finally(() => {
    if (mapa.get(id)?.promesa === promesa) mapa.delete(id);
  });
  mapa.set(id, { version: q.version_plan, promesa });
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
  await Promise.all(ids.map((id) => lanzarNegociacion(deps, fetch, catalogo, id)));
}

type ErrorCampo = { campo: string; motivo: string };

/**
 * Vota y, si el «no» reabre, lanza la renegociación con la semilla de reapertura. Respuesta común al enlace
 * (`/api/aprobar/:id/voto`) y a la mesa (`/api/quedadas/:id/votos`): `{estado, reabre}`, o el error de
 * `votar` con su código (404, 409 o 422 `{campo, motivo}[]`).
 */
export function responderVoto(
  c: Context,
  deps: Deps,
  fetch: Fetch,
  catalogo: ReturnType<typeof cargarCatalogo>,
  v: PeticionVoto,
): Response {
  try {
    const r = votar(deps.db, { now: deps.now, bus: busDe(deps), catalogo }, v);
    if (r.reabre) {
      void lanzarNegociacion(deps, fetch, catalogo, v.quedadaId, r.semilla);
      return c.json({ estado: 'negociando', reabre: true });
    }
    return c.json({ estado: r.estado, reabre: false });
  } catch (e) {
    if (!(e instanceof ErrorAprobacion)) throw e;
    if (e.status === 422) return c.json(e.errores ?? [], 422);
    return c.json({ error: e.message }, e.status);
  }
}

/** Lee el cuerpo JSON y lo valida con `esquema`; si no vale, trae la respuesta 422 `{campo, motivo}[]`. */
export async function leerCuerpo<T extends z.ZodType>(c: Context, esquema: T): Promise<{ ok: true; datos: z.infer<T> } | { ok: false; res: Response }> {
  let cuerpo: unknown;
  try {
    cuerpo = await c.req.json();
  } catch {
    return { ok: false, res: c.json([{ campo: '(cuerpo)', motivo: 'JSON no válido' }] satisfies ErrorCampo[], 422) };
  }
  const r = esquema.safeParse(cuerpo);
  if (!r.success) return { ok: false, res: c.json(erroresZod(r.error), 422) };
  return { ok: true, datos: r.data };
}

const VotoMesa = CuerpoVoto.extend({ agente_id: z.string({ error: 'agente obligatorio' }).min(1, 'agente obligatorio').max(64) });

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
    void lanzarNegociacion(deps, fetch, catalogo, id);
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

  // Antes de /:id: el historial (sin persona, tokens ni comentarios de votos).
  app.get('/', (c) => c.json(listarQuedadas(deps.db)));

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
      // Solo quién y qué en la versión vigente: sin motivos, comentarios ni tokens.
      votos: votosVigentes(deps.db, q.id),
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

  // Enlaces de aprobación (ADR 0004): salen solo en esta respuesta; volver a pedirlos invalida los anteriores.
  app.post('/:id/enlaces', (c) => {
    c.header('Cache-Control', 'no-store');
    try {
      return c.json({ enlaces: generarEnlaces(deps.db, deps, c.req.param('id')) });
    } catch (e) {
      if (!(e instanceof ErrorAprobacion)) throw e;
      return c.json({ error: e.status === 404 ? 'not_found' : e.message }, e.status === 404 ? 404 : 409);
    }
  });

  // Votar desde la mesa, sin token: solo si todos los participantes son locales y MESA_APRUEBA ≠ off.
  app.post('/:id/votos', async (c) => {
    const id = c.req.param('id');
    if (!leerQuedada(deps.db, id)) return c.json({ error: 'not_found' }, 404);
    if (!deps.config.mesaAprueba || !listarParticipantes(deps.db, id).every((p) => p.local))
      return c.json({ error: 'No se puede votar desde la mesa en esta quedada' }, 403);
    const r = await leerCuerpo(c, VotoMesa);
    if (!r.ok) return r.res;
    const { agente_id, decision, motivos, comentario } = r.datos;
    return responderVoto(c, deps, fetch, catalogo, { quedadaId: id, agenteId: agente_id, decision, motivos, comentario, via: 'mesa' });
  });

  // Calendario del plan aprobado.
  app.get('/:id/plan.ics', (c) => {
    const q = leerQuedada(deps.db, c.req.param('id'));
    if (!q) return c.json({ error: 'not_found' }, 404);
    if (q.estado !== 'aprobada' || q.plan_final === null) return c.json({ error: 'La quedada aún no está aprobada' }, 409);
    return c.body(planIcs(q.id, q.plan_final as PlanFinal, deps.now()), 200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="quedada.ics"',
    });
  });

  // Texto para copiar al grupo de WhatsApp.
  app.get('/:id/texto', (c) => {
    const q = leerQuedada(deps.db, c.req.param('id'));
    if (!q) return c.json({ error: 'not_found' }, 404);
    if (q.plan_final === null) return c.json({ error: 'Todavía no hay plan' }, 409);
    return c.body(textoWhatsapp(q.plan_final as PlanFinal), 200, { 'Content-Type': 'text/plain; charset=utf-8' });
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
