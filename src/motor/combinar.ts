import type { Dia, Plan, Preferencias, Temporal } from '../contenido/esquemas.js';
import { cumple } from './filtro.js';
import { aMinutos, deMinutos, type Opcion } from './opciones.js';

/** Minutos de traslado entre los dos planes de una combinación. */
export const TRASLADO_MIN = 30;

export type OpcionCombinada = {
  plan_id: string;
  plan_id_2: string;
  dia: Dia;
  fecha: string;
  inicio: string;
  /** Suma de duraciones + `TRASLADO_MIN`. */
  duracion_min: number;
  /** Suma de costes por persona. */
  coste_pp: number;
  zona: string;
};

const abierto = (plan: Plan, dia: Dia, ini: number, fin: number) =>
  plan.horario[dia].some((f) => aMinutos(f.desde) <= ini && fin <= aMinutos(f.hasta));

/**
 * Combina dos opciones del mismo día (ARCHITECTURE §4.1 paso 6): `a` a su hora de inicio y `b` justo después,
 * tras `TRASLADO_MIN` de traslado. Solo si son planes distintos, el bloque entero cabe en una franja de quien
 * propone y la suma de costes en su presupuesto. El filtro no se reimplementa: se pasa `cumple` a cada plan
 * por separado (a su hora real) y al bloque completo (duración y coste sumados) para franjas y costes.
 */
export function combinar(
  a: Opcion,
  b: Opcion,
  persona: { prefs: Preferencias; temporales: Temporal[] },
): OpcionCombinada | null {
  if (a.dia !== b.dia || a.plan.id === b.plan.id) return null;
  const { prefs, temporales } = persona;
  const ini = aMinutos(a.inicio);
  const iniB = ini + a.plan.duracion_min + TRASLADO_MIN;
  const duracion = a.plan.duracion_min + b.plan.duracion_min + TRASLADO_MIN;
  const coste = a.plan.coste_pp + b.plan.coste_pp;
  if (ini + duracion > 24 * 60) return null;
  if (coste > prefs.presupuesto_max) return null;
  if (!abierto(a.plan, a.dia, ini, iniB - TRASLADO_MIN) || !abierto(b.plan, b.dia, iniB, ini + duracion)) return null;

  const opB: Opcion = { ...b, inicio: deMinutos(iniB) };
  const bloque: Opcion = { ...a, plan: { ...a.plan, duracion_min: duracion, coste_pp: coste } };
  for (const o of [a, opB, bloque]) if (!cumple(o, prefs, temporales).ok) return null;

  return {
    plan_id: a.plan.id,
    plan_id_2: b.plan.id,
    dia: a.dia,
    fecha: a.fecha,
    inicio: a.inicio,
    duracion_min: duracion,
    coste_pp: coste,
    zona: a.plan.zona === b.plan.zona ? a.plan.zona : `${a.plan.zona} y ${b.plan.zona}`,
  };
}
