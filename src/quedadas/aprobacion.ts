import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { z } from 'zod';
import type { Plan } from '../contenido/esquemas.js';
import type { Bus } from '../moderador/bus.js';
import { contextoDeRechazo, MOTIVOS, temporalesDeRechazo, type MotivoRechazo, type PlanRechazado } from '../motor/rechazo.js';
import {
  actualizarEstado,
  anadirTemporales,
  anularTokens,
  guardarTokenHash,
  guardarVoto,
  insertarEvento,
  leerQuedada,
  leerTokens,
  leerVotos,
  listarParticipantes,
  ultimoSeq,
  type Decision,
  type EstadoQuedada,
  type Evento,
  type Participante,
  type TipoEvento,
  type ViaVoto,
} from './repo.js';

/**
 * Aprobación del plan final (ARCHITECTURE §4.4, ADR 0004): enlaces con token, votos por enlace y desde la mesa,
 * reaperturas (máximo 2) y cierre. El token solo existe en la respuesta de `generarEnlaces`: en BD va su
 * SHA-256 y nunca se escribe en `evento`, logs ni SSE. El comentario libre del voto se queda en `voto`.
 */

/** Vigencia de un enlace desde que se emite. */
export const VIGENCIA_TOKEN_MS = 7 * 24 * 60 * 60 * 1000;
/** Reaperturas máximas: con 2, el «no» ya no se admite. */
export const MAX_REAPERTURAS = 2;
export const MAX_COMENTARIO = 140;

const ESTADOS_CON_ENLACE: readonly EstadoQuedada[] = ['negociando', 'esperando_aprobaciones'];

export type ErrorCampo = { campo: string; motivo: string };

/**
 * Semilla de la renegociación de `version` (> 0): `semilla + version`, dentro del rango del Turno A2A
 * (0..0xffffffff). No se guarda: la reanudación tras un reinicio la vuelve a calcular igual.
 */
export const semillaDeVersion = (semilla: number, version: number): number => (version > 0 ? (semilla + version) % 0x1_0000_0000 : semilla);

/** Cuerpo de un voto (enlace y mesa). Las reglas de negocio (motivos con «no», duplicados…) las aplica `votar`. */
export const CuerpoVoto = z.object({
  decision: z.enum(['si', 'no'], { error: '«si» o «no»' }),
  motivos: z.array(z.enum(MOTIVOS, { error: `motivo desconocido; valen: ${MOTIVOS.join(', ')}` })).max(MOTIVOS.length).optional(),
  // Caracteres como los cuenta SQLite (`length`), no unidades UTF-16: un emoji cuenta uno.
  comentario: z
    .string()
    .refine((s) => [...s].length <= MAX_COMENTARIO, `máximo ${MAX_COMENTARIO} caracteres`)
    .nullable()
    .optional(),
});

/** Errores de zod como `{campo, motivo}[]`. */
export const erroresZod = (e: z.ZodError): ErrorCampo[] =>
  e.issues.map((i) => ({ campo: String(i.path[0] ?? '(cuerpo)'), motivo: i.message }));

/** Error de dominio con su código HTTP; `errores` solo en los 422. */
export class ErrorAprobacion extends Error {
  constructor(
    readonly status: 404 | 409 | 422,
    mensaje: string,
    readonly errores?: ErrorCampo[],
  ) {
    super(mensaje);
    this.name = 'ErrorAprobacion';
  }
}

export interface DepsAprobacion {
  now: () => Date;
  config: { baseUrl: string };
  bus: Bus;
  catalogo: Plan[];
}

export const hashToken = (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex');

export interface Enlace {
  agente_id: string;
  nombre: string;
  url: string;
}

/** Un token nuevo por participante (sobrescribe el anterior). Devuelve los enlaces; es la única vez que salen. */
export function generarEnlaces(db: DatabaseSync, deps: Pick<DepsAprobacion, 'now' | 'config'>, quedadaId: string): Enlace[] {
  const q = leerQuedada(db, quedadaId);
  if (!q) throw new ErrorAprobacion(404, 'quedada inexistente');
  if (!ESTADOS_CON_ENLACE.includes(q.estado)) throw new ErrorAprobacion(409, 'la quedada está cerrada');
  const emitido = deps.now().toISOString();
  const base = deps.config.baseUrl.replace(/\/+$/, '');
  const enlaces: Enlace[] = [];
  db.exec('BEGIN');
  try {
    for (const p of listarParticipantes(db, quedadaId)) {
      const token = randomBytes(32).toString('base64url');
      guardarTokenHash(db, quedadaId, p.agente_id, hashToken(token), emitido);
      enlaces.push({
        agente_id: p.agente_id,
        nombre: p.persona.personalidad.nombre,
        url: `${base}/aprobar/${encodeURIComponent(quedadaId)}#t=${token}`,
      });
    }
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return enlaces;
}

/**
 * Participante dueño del token, o null si no vale (no distingue la causa). Compara en tiempo constante contra
 * TODOS los participantes, también los que no tienen enlace, sin cortar al encontrarlo.
 */
export function resolverToken(db: DatabaseSync, quedadaId: string, token: string | null | undefined, now: Date): Participante | null {
  const recibido = createHash('sha256')
    .update(typeof token === 'string' ? token : '', 'utf8')
    .digest();
  const vacio = typeof token !== 'string' || token.length === 0;
  const q = leerQuedada(db, quedadaId);
  const filas = q ? leerTokens(db, quedadaId) : [];
  const relleno = Buffer.alloc(32);
  let dueno: (typeof filas)[number] | null = null;
  for (const f of filas) {
    const guardado = f.token_hash && /^[0-9a-f]{64}$/.test(f.token_hash) ? Buffer.from(f.token_hash, 'hex') : relleno;
    const igual = timingSafeEqual(recibido, guardado);
    if (igual && guardado !== relleno && dueno === null) dueno = f;
  }
  if (vacio || !q || !dueno || !ESTADOS_CON_ENLACE.includes(q.estado)) return null;
  const emitido = dueno.token_emitido_el ? Date.parse(dueno.token_emitido_el) : NaN;
  if (!Number.isFinite(emitido) || !(now.getTime() < emitido + VIGENCIA_TOKEN_MS)) return null;
  return listarParticipantes(db, quedadaId).find((p) => p.agente_id === dueno.agente_id) ?? null;
}

export interface PeticionVoto {
  quedadaId: string;
  agenteId: string;
  decision: Decision;
  motivos?: readonly string[];
  comentario?: string | null;
  via: ViaVoto;
}

export type ResultadoVoto = { reabre: false; estado: EstadoQuedada } | { reabre: true; semilla: number };

/** Votos de la versión vigente, sin motivos ni comentario (lo que ve la mesa). */
export function votosVigentes(db: DatabaseSync, quedadaId: string): { agente_id: string; decision: Decision }[] {
  const q = leerQuedada(db, quedadaId);
  if (!q) return [];
  return leerVotos(db, quedadaId, q.version_plan).map((v) => ({ agente_id: v.agente_id, decision: v.decision }));
}

export function votar(db: DatabaseSync, deps: Pick<DepsAprobacion, 'now' | 'bus' | 'catalogo'>, v: PeticionVoto): ResultadoVoto {
  const q = leerQuedada(db, v.quedadaId);
  if (!q) throw new ErrorAprobacion(404, 'quedada inexistente');
  if (q.estado !== 'esperando_aprobaciones') throw new ErrorAprobacion(409, 'la quedada no está esperando aprobaciones');

  const participantes = listarParticipantes(db, q.id);
  const errores: ErrorCampo[] = [];
  if (!participantes.some((p) => p.agente_id === v.agenteId)) errores.push({ campo: 'agente_id', motivo: 'no participa en esta quedada' });
  if (v.decision !== 'si' && v.decision !== 'no') errores.push({ campo: 'decision', motivo: '«si» o «no»' });
  const motivos = [...new Set(v.motivos ?? [])];
  if (v.decision === 'no') {
    if (motivos.length === 0) errores.push({ campo: 'motivos', motivo: 'marca al menos un motivo' });
    else if (motivos.some((m) => !(MOTIVOS as readonly string[]).includes(m)))
      errores.push({ campo: 'motivos', motivo: `motivo desconocido; valen: ${MOTIVOS.join(', ')}` });
  }
  const comentario = v.comentario ?? null;
  if (comentario !== null && (typeof comentario !== 'string' || [...comentario].length > MAX_COMENTARIO))
    errores.push({ campo: 'comentario', motivo: `máximo ${MAX_COMENTARIO} caracteres` });
  if (errores.length) throw new ErrorAprobacion(422, 'voto no válido', errores);

  const version = q.version_plan;
  if (leerVotos(db, q.id, version).some((x) => x.agente_id === v.agenteId)) throw new ErrorAprobacion(409, 'ya votó esta versión del plan');
  if (v.decision === 'no' && q.reaperturas >= MAX_REAPERTURAS) throw new ErrorAprobacion(409, 'no quedan reaperturas');

  // Las temporales se calculan antes de tocar la BD: si el plan no está en el catálogo, no se guarda nada.
  const plan = q.plan_final as PlanRechazado;
  const temporales =
    v.decision === 'no' ? temporalesDeRechazo(plan, motivos as MotivoRechazo[], contextoDeRechazo(plan, deps.catalogo)) : [];

  const ahora = deps.now().toISOString();
  let seq = ultimoSeq(db, q.id);
  // Los eventos se insertan dentro de la transacción y se publican al bus solo tras el COMMIT: si hay ROLLBACK,
  // el SSE en vivo no recibe eventos que no quedan en el log.
  const pendientes: Evento[] = [];
  const evento = (tipo: TipoEvento, payload: unknown, agente_id: string | null) => {
    const ev: Evento = { quedada_id: q.id, seq: ++seq, tipo, ronda: 0, version_plan: version, agente_id, payload, creado_el: ahora };
    if (insertarEvento(db, ev)) pendientes.push(ev);
  };

  db.exec('BEGIN');
  try {
    const nuevo = guardarVoto(db, {
      quedada_id: q.id,
      agente_id: v.agenteId,
      version_plan: version,
      decision: v.decision,
      motivos: v.decision === 'no' ? motivos : [],
      comentario,
      via: v.via,
      creado_el: ahora,
    });
    if (!nuevo) throw new ErrorAprobacion(409, 'ya votó esta versión del plan');
    evento('voto', { decision: v.decision }, v.agenteId);

    let resultado: ResultadoVoto;
    if (v.decision === 'no') {
      anadirTemporales(db, q.id, v.agenteId, temporales);
      const reaperturas = q.reaperturas + 1;
      actualizarEstado(db, q.id, { estado: 'negociando', reaperturas, plan_final: null, motivo_cierre: null, cerrada_el: null });
      evento('reapertura', { reaperturas, motivos }, v.agenteId);
      resultado = { reabre: true, semilla: semillaDeVersion(q.semilla, version) };
    } else {
      const sies = leerVotos(db, q.id, version).filter((x) => x.decision === 'si').length;
      if (sies === participantes.length) {
        actualizarEstado(db, q.id, { estado: 'aprobada', cerrada_el: ahora });
        anularTokens(db, q.id);
        evento('cierre', { estado: 'aprobada', motivo: q.motivo_cierre }, null);
        resultado = { reabre: false, estado: 'aprobada' };
      } else resultado = { reabre: false, estado: q.estado };
    }
    db.exec('COMMIT');
    for (const ev of pendientes) deps.bus.publicar(ev);
    return resultado;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
