/**
 * Flujo en directo de la mesa (SSE, ADR 0005), módulo PURO: sin React ni Next. Todo lo del navegador
 * (EventSource, document, setTimeout) es inyectable para los tests.
 *
 * - Abre `/api/quedadas/<id>/eventos` y escucha los tipos de evento de `src/quedadas/repo.ts`.
 * - Guarda el último `seq` y descarta los `seq <= ultimo` (sin duplicados aunque el servidor repita).
 * - En `error` cierra y reabre con `?desde=<ultimo>` tras una espera creciente (el EventSource nativo
 *   reintentaría con Last-Event-ID, pero no podemos limitar su ritmo ni saber cuándo se rinde).
 * - Al volver la pestaña a visible con la conexión cerrada, reabre ya.
 * - Tras `cierre` cierra y no vuelve a abrir.
 */

export const TIPOS_EVENTO = ['moderador', 'agente', 'plan_final', 'voto', 'reapertura', 'cierre', 'descartado'] as const;
export type TipoEvento = (typeof TIPOS_EVENTO)[number];

/** Evento tal como lo manda el SSE (la fila de `evento` sin `quedada_id`). */
export interface EventoMesa {
  seq: number;
  tipo: TipoEvento;
  ronda: number;
  version_plan: number;
  agente_id: string | null;
  payload: unknown;
  creado_el: string;
}

export type EstadoConexion = 'conectado' | 'reconectando' | 'cerrado';

interface MensajeSSE {
  data: string;
  lastEventId: string;
}
export interface EventSourceLike {
  readonly readyState: number;
  addEventListener(tipo: string, fn: (e: MensajeSSE) => void): void;
  close(): void;
}
export type EventSourceCtor = new (url: string) => EventSourceLike;
export interface DocLike {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(tipo: 'visibilitychange', fn: () => void): void;
  removeEventListener(tipo: 'visibilitychange', fn: () => void): void;
}

export interface OpcionesMesa {
  onEvento: (e: EventoMesa) => void;
  onEstado?: (s: EstadoConexion) => void;
  /** Por defecto, `globalThis.EventSource`. */
  EventSource?: EventSourceCtor;
  /** Por defecto, `globalThis.document` (si existe). */
  doc?: DocLike;
  /** Último seq ya aplicado (p. ej. por un GET previo); por defecto 0. */
  desde?: number;
  /** Programa un reintento; por defecto `setTimeout`. */
  programar?: (fn: () => void, ms: number) => void;
}

export interface Mesa {
  /** Último seq entregado. */
  ultimo(): number;
  /** Corta la conexión y deja de reintentar. */
  cerrar(): void;
}

const CERRADO = 2;
const ESPERA_MIN_MS = 1000;
const ESPERA_MAX_MS = 10_000;

export function abrirMesa(id: string, o: OpcionesMesa): Mesa {
  const ES = o.EventSource ?? (globalThis as { EventSource?: EventSourceCtor }).EventSource;
  if (!ES) throw new Error('EventSource no disponible');
  const doc = o.doc ?? (globalThis as { document?: DocLike }).document;
  const programar = o.programar ?? ((fn, ms) => void setTimeout(fn, ms));
  const base = `/api/quedadas/${encodeURIComponent(id)}/eventos`;

  let ultimo = o.desde ?? 0;
  let es: EventSourceLike | null = null;
  let terminado = false;
  let fallos = 0;
  /** Cada conexión y cada reintento lleva un número; lo viejo que llegue tarde se ignora. */
  let generacion = 0;
  let estado: EstadoConexion | null = null;

  const avisar = (s: EstadoConexion) => {
    if (s === estado) return;
    estado = s;
    o.onEstado?.(s);
  };

  function conectar() {
    if (terminado) return;
    es?.close();
    const gen = ++generacion;
    const url = ultimo > 0 ? `${base}?desde=${ultimo}` : base;
    const fuente = new ES!(url);
    es = fuente;
    fuente.addEventListener('open', () => {
      if (gen !== generacion) return;
      fallos = 0;
      avisar('conectado');
    });
    for (const tipo of TIPOS_EVENTO) fuente.addEventListener(tipo, (m) => recibir(gen, tipo, m));
    fuente.addEventListener('error', () => {
      if (gen !== generacion || terminado) return;
      fuente.close();
      avisar('reconectando');
      const espera = Math.min(ESPERA_MIN_MS * 2 ** fallos, ESPERA_MAX_MS);
      fallos += 1;
      const reintento = generacion;
      programar(() => {
        // Si entretanto se reabrió (p. ej. por visibilidad), este reintento sobra.
        if (reintento === generacion && !terminado) conectar();
      }, espera);
    });
  }

  function recibir(gen: number, tipo: TipoEvento, m: MensajeSSE) {
    if (gen !== generacion || terminado) return;
    let datos: Partial<EventoMesa>;
    try {
      datos = JSON.parse(m.data) as Partial<EventoMesa>;
    } catch {
      return;
    }
    const seq = typeof datos.seq === 'number' ? datos.seq : Number(m.lastEventId);
    if (!Number.isInteger(seq) || seq <= ultimo) return;
    ultimo = seq;
    // Un evento recibido prueba que la conexión está viva aunque no haya llegado `open`.
    avisar('conectado');
    o.onEvento({
      seq,
      tipo,
      ronda: datos.ronda ?? 0,
      version_plan: datos.version_plan ?? 0,
      agente_id: datos.agente_id ?? null,
      payload: datos.payload ?? null,
      creado_el: datos.creado_el ?? '',
    });
    if (tipo === 'cierre') terminar();
  }

  function alCambiarVisibilidad() {
    if (terminado || doc?.visibilityState !== 'visible') return;
    if (es === null || es.readyState === CERRADO) conectar();
  }

  function terminar() {
    terminado = true;
    generacion += 1;
    es?.close();
    doc?.removeEventListener('visibilitychange', alCambiarVisibilidad);
    avisar('cerrado');
  }

  doc?.addEventListener('visibilitychange', alCambiarVisibilidad);
  conectar();

  return { ultimo: () => ultimo, cerrar: terminar };
}
