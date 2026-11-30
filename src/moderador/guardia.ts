import type { OpcionEstructurada } from '../a2a/mensajes.js';
import type { Plan, Preferencias, Temporal } from '../contenido/esquemas.js';
import { enTemporada, findeDesdeSabado } from '../motor/calendario.js';
import { TRASLADO_MIN } from '../motor/combinar.js';
import { cumple, type Categoria } from '../motor/filtro.js';
import { aMinutos, deMinutos, type Opcion } from '../motor/opciones.js';
import { puntua } from '../motor/puntuacion.js';

/**
 * Guardia del moderador (ARCHITECTURE §4.1 paso 9): antes de publicar un plan final se revalida con
 * `motor/filtro.ts` contra el `persona_json.preferencias` + temporales de TODOS los participantes, con los
 * datos del catálogo (nunca los números del mensaje). Así la garantía de líneas rojas no depende de lo que
 * digan los agentes.
 *
 * `aOpcionesMotor` duplica a propósito `aOpciones` de `agentes/cerebro.ts`: `src/moderador/**` no puede
 * importar `src/agentes/**` (test de aislamiento). Si cambia una, hay que cambiar la otra.
 */

export type CategoriaGuardia = Categoria | 'plan_desconocido' | 'horario';
export type ViolacionGuardia = { agente_id: string | null; categoria: CategoriaGuardia; detalle: string };
export type ParticipanteGuardia = { agente_id: string; preferencias: Preferencias; temporales: Temporal[] };
export type ResultadoGuardia = { ok: true; ops: Opcion[] } | { ok: false; violaciones: ViolacionGuardia[] };

/**
 * Opciones del motor de una opción estructurada: un plan a su hora o, con `plan_id_2`, los dos planes a su hora
 * real (el segundo tras `TRASLADO_MIN`) y el bloque completo (duraciones + traslado, costes sumados).
 * null si algún plan no está en el catálogo o el bloque pasa de medianoche.
 */
export function aOpcionesMotor(o: OpcionEstructurada, catalogo: Plan[], sabado: string): Opcion[] | null {
  const plan = catalogo.find((p) => p.id === o.plan_id);
  if (!plan) return null;
  const fecha = findeDesdeSabado(sabado)[o.dia];
  const a: Opcion = { plan, dia: o.dia, fecha, inicio: o.hora_inicio };
  if (o.plan_id_2 === undefined) return [a];
  const plan2 = catalogo.find((p) => p.id === o.plan_id_2);
  if (!plan2) return null;
  const ini = aMinutos(o.hora_inicio);
  const iniB = ini + plan.duracion_min + TRASLADO_MIN;
  const fin = iniB + plan2.duracion_min;
  if (fin > 24 * 60) return null;
  const b: Opcion = { plan: plan2, dia: o.dia, fecha, inicio: deMinutos(iniB) };
  const bloque: Opcion = { ...a, plan: { ...plan, duracion_min: fin - ini, coste_pp: plan.coste_pp + plan2.coste_pp } };
  return [a, b, bloque];
}

/** El plan está abierto en todo su tramo y en temporada ese día. */
function abierto(o: Opcion): boolean {
  const ini = aMinutos(o.inicio);
  const fin = ini + o.plan.duracion_min;
  return enTemporada(o.plan, o.fecha) && o.plan.horario[o.dia].some((f) => aMinutos(f.desde) <= ini && fin <= aMinutos(f.hasta));
}

/** Planes reales (sin el bloque) de una conversión. */
export const planesDe = (ops: Opcion[]): Opcion[] => (ops.length === 1 ? ops : ops.slice(0, 2));

export function revalidar(
  opcion: OpcionEstructurada,
  catalogo: Plan[],
  participantes: ParticipanteGuardia[],
  sabado: string,
): ResultadoGuardia {
  const ops = aOpcionesMotor(opcion, catalogo, sabado);
  if (!ops) return { ok: false, violaciones: [{ agente_id: null, categoria: 'plan_desconocido', detalle: 'plan fuera del catálogo' }] };
  const violaciones: ViolacionGuardia[] = [];
  for (const o of planesDe(ops))
    if (!abierto(o)) violaciones.push({ agente_id: null, categoria: 'horario', detalle: `${o.plan.id} cerrado o fuera de temporada a esa hora` });
  for (const p of participantes)
    for (const o of ops) {
      const r = cumple(o, p.preferencias, p.temporales);
      if (!r.ok) for (const v of r.violaciones) violaciones.push({ agente_id: p.agente_id, ...v });
    }
  return violaciones.length === 0 ? { ok: true, ops } : { ok: false, violaciones };
}

/** Puntuación 0..10 de una opción ya convertida para una persona: la media de sus planes, redondeada. */
export function puntuarOps(ops: Opcion[], preferencias: Preferencias, temporales: Temporal[]): number {
  const ps = planesDe(ops).map((o) => puntua(o, preferencias, temporales).puntos);
  return Math.round(ps.reduce((s, p) => s + p, 0) / ps.length);
}
