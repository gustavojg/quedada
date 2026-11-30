import { Temporal, type Dia, type Plan } from '../contenido/esquemas.js';
import { TRASLADO_MIN } from './combinar.js';
import { aMinutos, deMinutos } from './opciones.js';

/**
 * Tabla de rechazo de F4: un «no me vale» con motivos se convierte en preferencias temporales del que rechaza,
 * solo para esa quedada. Puro: sin BD, red ni reloj. La fila común `excluir_opcion` va siempre primero.
 */

export const MOTIVOS = ['muy_caro', 'lejos', 'no_puedo_dia_hora', 'tipo_plan', 'demasiado_movido', 'demasiado_tranquilo', 'otro'] as const;
export type MotivoRechazo = (typeof MOTIVOS)[number];

/** Campos de `plan_final_json` que hacen falta. */
export interface PlanRechazado {
  plan_id: string;
  plan_id_2?: string;
  dia: Dia;
  hora_inicio: string;
  duracion_min: number;
  coste_pp: number;
}

/** Datos del catálogo del plan rechazado (`contextoDeRechazo`). */
export interface ContextoRechazo {
  tipo_plan: string;
  /** Tipo del segundo plan, si es combinado. */
  tipo_plan_2?: string;
  /** Trayecto del plan (en un combinado, el mayor de los dos). */
  trayecto_min: number;
  /** Hora real de inicio del segundo plan, si es combinado. */
  hora_inicio_2?: string;
}

/** Saca del catálogo el tipo, el trayecto y la hora del segundo plan; lanza si un plan no está. */
export function contextoDeRechazo(plan: PlanRechazado, catalogo: Plan[]): ContextoRechazo {
  const buscar = (id: string) => {
    const p = catalogo.find((x) => x.id === id);
    if (!p) throw new Error(`plan ${id}: no está en el catálogo`);
    return p;
  };
  const a = buscar(plan.plan_id);
  if (plan.plan_id_2 === undefined) return { tipo_plan: a.tipo, trayecto_min: a.trayecto_min };
  const b = buscar(plan.plan_id_2);
  return {
    tipo_plan: a.tipo,
    tipo_plan_2: b.tipo,
    trayecto_min: Math.max(a.trayecto_min, b.trayecto_min),
    hora_inicio_2: deMinutos(aMinutos(plan.hora_inicio) + a.duracion_min + TRASLADO_MIN),
  };
}

const ULTIMO_MINUTO = 23 * 60 + 59;

export function temporalesDeRechazo(plan: PlanRechazado, motivos: readonly MotivoRechazo[], ctx: ContextoRechazo): Temporal[] {
  if (motivos.length === 0) throw new Error('rechazo sin motivos');
  for (const m of motivos) if (!(MOTIVOS as readonly string[]).includes(m)) throw new Error(`motivo de rechazo desconocido: ${String(m)}`);

  const filas: Temporal[] = [{ tipo: 'excluir_opcion', plan_id: plan.plan_id, dia: plan.dia, hora: plan.hora_inicio }];
  if (plan.plan_id_2 !== undefined) {
    if (ctx.hora_inicio_2 === undefined) throw new Error('plan combinado sin hora del segundo plan');
    filas.push({ tipo: 'excluir_opcion', plan_id: plan.plan_id_2, dia: plan.dia, hora: ctx.hora_inicio_2 });
  }
  for (const m of motivos) {
    switch (m) {
      case 'muy_caro':
        filas.push({ tipo: 'coste_max', euros: Math.min(plan.coste_pp, Math.max(0, plan.coste_pp - 1)) });
        break;
      case 'lejos':
        filas.push({ tipo: 'trayecto_max', minutos: Math.max(0, ctx.trayecto_min - 10) });
        break;
      case 'no_puedo_dia_hora': {
        const ini = aMinutos(plan.hora_inicio);
        const fin = Math.min(ULTIMO_MINUTO, ini + plan.duracion_min);
        if (fin > ini) filas.push({ tipo: 'quitar_franja', dia: plan.dia, desde: plan.hora_inicio, hasta: deMinutos(fin) });
        break;
      }
      case 'tipo_plan':
        filas.push({ tipo: 'excluir_tipo', tipo_plan: ctx.tipo_plan });
        if (ctx.tipo_plan_2 !== undefined) filas.push({ tipo: 'excluir_tipo', tipo_plan: ctx.tipo_plan_2 });
        break;
      case 'demasiado_movido':
        filas.push({ tipo: 'energia_delta', delta: -1 });
        break;
      case 'demasiado_tranquilo':
        filas.push({ tipo: 'energia_delta', delta: 1 });
        break;
      case 'otro':
        break;
    }
  }
  const vistas = new Set<string>();
  return filas
    .filter((f) => {
      const k = JSON.stringify(f);
      if (vistas.has(k)) return false;
      vistas.add(k);
      return true;
    })
    .map((f) => Temporal.parse(f));
}
