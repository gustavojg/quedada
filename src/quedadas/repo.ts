import type { DatabaseSync } from 'node:sqlite';
import { Personalidad, Preferencias, Temporal, type Persona } from '../contenido/esquemas.js';

/**
 * Acceso a BD de quedadas, participantes y eventos (ARCHITECTURE §3.2), sin ORM. Las tablas las crea
 * `src/db.ts`. `persona_json` se congela al crear la quedada: editar o borrar el agente después no cambia
 * la negociación ni el historial.
 */

export type EstadoQuedada = 'negociando' | 'esperando_aprobaciones' | 'aprobada' | 'sin_acuerdo' | 'cancelada';
export type MotivoCierre = 'acuerdo' | 'votacion' | 'sin_plan' | 'sin_plan_reapertura' | 'agente_no_responde';
export type TipoEvento = 'moderador' | 'agente' | 'plan_final' | 'voto' | 'reapertura' | 'cierre' | 'descartado';

export interface Quedada {
  id: string;
  sabado: string;
  semilla: number;
  max_rondas: number;
  estado: EstadoQuedada;
  version_plan: number;
  reaperturas: number;
  plan_final: unknown;
  motivo_cierre: MotivoCierre | null;
  rapida: boolean;
  creada_el: string;
  cerrada_el: string | null;
}

export interface Participante {
  quedada_id: string;
  agente_id: string;
  orden: number;
  local: boolean;
  persona: Persona;
  temporales: Temporal[];
}

/** Fila de `evento`. `payload` se guarda como JSON y nunca lleva tokens. */
export interface Evento {
  quedada_id: string;
  seq: number;
  tipo: TipoEvento;
  ronda: number;
  version_plan: number;
  agente_id: string | null;
  payload: unknown;
  creado_el: string;
}

type FilaQuedada = Omit<Quedada, 'plan_final' | 'rapida'> & { plan_final_json: string | null; rapida: number };

export function crearQuedada(
  db: DatabaseSync,
  q: { id: string; sabado: string; semilla: number; maxRondas: number; rapida: boolean; now: Date; participantes: string[] },
): void {
  const leer = db.prepare('SELECT personalidad_json, preferencias_json FROM agente WHERE id = ?');
  const personas: Persona[] = q.participantes.map((id) => {
    const fila = leer.get(id) as { personalidad_json: string; preferencias_json: string } | undefined;
    if (!fila) throw new Error(`agente ${id}: no existe`);
    return {
      id,
      personalidad: Personalidad.parse(JSON.parse(fila.personalidad_json)),
      preferencias: Preferencias.parse(JSON.parse(fila.preferencias_json)),
    };
  });
  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO quedada (id, sabado, semilla, max_rondas, estado, rapida, creada_el)
       VALUES (?, ?, ?, ?, 'negociando', ?, ?)`,
    ).run(q.id, q.sabado, q.semilla, q.maxRondas, q.rapida ? 1 : 0, q.now.toISOString());
    const ins = db.prepare(
      `INSERT INTO participante (quedada_id, agente_id, orden, local, persona_json) VALUES (?, ?, ?, 1, ?)`,
    );
    personas.forEach((p, orden) => ins.run(q.id, p.id, orden, JSON.stringify(p)));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

const deFila = (f: FilaQuedada): Quedada => {
  const { plan_final_json, rapida, ...resto } = f;
  return { ...resto, rapida: rapida === 1, plan_final: plan_final_json === null ? null : (JSON.parse(plan_final_json) as unknown) };
};

export function leerQuedada(db: DatabaseSync, id: string): Quedada | null {
  const f = db
    .prepare(
      `SELECT id, sabado, semilla, max_rondas, estado, version_plan, reaperturas, plan_final_json, motivo_cierre,
              rapida, creada_el, cerrada_el
       FROM quedada WHERE id = ?`,
    )
    .get(id) as FilaQuedada | undefined;
  return f ? deFila(f) : null;
}

/** Ids de las quedadas en un estado, en orden de creación. */
export function quedadasEnEstado(db: DatabaseSync, estado: EstadoQuedada): string[] {
  const filas = db.prepare('SELECT id FROM quedada WHERE estado = ? ORDER BY creada_el, id').all(estado) as { id: string }[];
  return filas.map((f) => f.id);
}

export function listarParticipantes(db: DatabaseSync, quedadaId: string): Participante[] {
  const filas = db
    .prepare(
      `SELECT quedada_id, agente_id, orden, local, persona_json, temporales_json
       FROM participante WHERE quedada_id = ? ORDER BY orden, agente_id`,
    )
    .all(quedadaId) as {
    quedada_id: string;
    agente_id: string;
    orden: number;
    local: number;
    persona_json: string;
    temporales_json: string;
  }[];
  return filas.map((f) => ({
    quedada_id: f.quedada_id,
    agente_id: f.agente_id,
    orden: f.orden,
    local: f.local === 1,
    persona: JSON.parse(f.persona_json) as Persona,
    temporales: (JSON.parse(f.temporales_json) as unknown[]).map((t) => Temporal.parse(t)),
  }));
}

export interface CambioEstado {
  estado?: EstadoQuedada;
  motivo_cierre?: MotivoCierre | null;
  plan_final?: unknown;
  version_plan?: number;
  cerrada_el?: string | null;
}

/** Actualiza solo los campos presentes. */
export function actualizarEstado(db: DatabaseSync, id: string, cambio: CambioEstado): void {
  const sets: string[] = [];
  const vals: (string | number | null)[] = [];
  const poner = (col: string, v: string | number | null) => {
    sets.push(`${col} = ?`);
    vals.push(v);
  };
  if (cambio.estado !== undefined) poner('estado', cambio.estado);
  if (cambio.motivo_cierre !== undefined) poner('motivo_cierre', cambio.motivo_cierre);
  if (cambio.plan_final !== undefined) poner('plan_final_json', cambio.plan_final === null ? null : JSON.stringify(cambio.plan_final));
  if (cambio.version_plan !== undefined) poner('version_plan', cambio.version_plan);
  if (cambio.cerrada_el !== undefined) poner('cerrada_el', cambio.cerrada_el);
  if (sets.length === 0) return;
  db.prepare(`UPDATE quedada SET ${sets.join(', ')} WHERE id = ?`).run(...vals, id);
}

type FilaEvento = Omit<Evento, 'payload'> & { payload_json: string };

/** Eventos con `seq > desde`, en orden de `seq`. */
export function eventosDesde(db: DatabaseSync, quedadaId: string, desde: number): Evento[] {
  const filas = db
    .prepare(
      `SELECT quedada_id, seq, tipo, ronda, version_plan, agente_id, payload_json, creado_el
       FROM evento WHERE quedada_id = ? AND seq > ? ORDER BY seq`,
    )
    .all(quedadaId, desde) as FilaEvento[];
  return filas.map(({ payload_json, ...e }) => ({ ...e, payload: JSON.parse(payload_json) as unknown }));
}

/** `token_version` vigente del agente (1 si ya no existe: el agente responderá 401). */
export function versionToken(db: DatabaseSync, agenteId: string): number {
  const f = db.prepare('SELECT token_version FROM agente WHERE id = ?').get(agenteId) as { token_version: number } | undefined;
  return f?.token_version ?? 1;
}

/** Mayor `seq` de los eventos de versiones anteriores a `version` (0 si no hay): base de la negociación. */
export function ultimoSeqAntesDe(db: DatabaseSync, quedadaId: string, version: number): number {
  const f = db
    .prepare('SELECT COALESCE(MAX(seq), 0) AS n FROM evento WHERE quedada_id = ? AND version_plan < ?')
    .get(quedadaId, version) as { n: number };
  return f.n;
}

/** Inserción idempotente por PK `(quedada_id, seq)`: true si la fila es nueva. */
export function insertarEvento(db: DatabaseSync, ev: Evento): boolean {
  const r = db
    .prepare(
      `INSERT INTO evento (quedada_id, seq, tipo, ronda, version_plan, agente_id, payload_json, creado_el)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(quedada_id, seq) DO NOTHING`,
    )
    .run(ev.quedada_id, ev.seq, ev.tipo, ev.ronda, ev.version_plan, ev.agente_id, JSON.stringify(ev.payload), ev.creado_el);
  return Number(r.changes) === 1;
}
