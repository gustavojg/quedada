import type { Dia, Plan } from '../contenido/esquemas.js';
import { enTemporada, findeDesdeSabado } from './calendario.js';

export type Opcion = { plan: Plan; dia: Dia; fecha: string; inicio: string };

/** Paso entre horas de inicio, alineado al reloj (:00 y :30). */
export const PASO_MIN = 30;
const DIAS: readonly Dia[] = ['sabado', 'domingo'];

/** 'HH:MM' → minutos desde medianoche. */
export function aMinutos(hora: string): number {
  const [h, m] = hora.split(':').map(Number) as [number, number];
  return h * 60 + m;
}

/** Minutos desde medianoche → 'HH:MM'. */
export function deMinutos(n: number): string {
  return `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
}

/**
 * Opciones (plan, día, hora) del fin de semana que empieza en `sabadoISO`: inicios cada 30 min dentro de cada
 * franja del horario del plan, de modo que el plan entero cabe; solo los días en temporada. Orden: plan.id,
 * sábado antes que domingo, hora ascendente; sin duplicados.
 */
export function generarOpciones(catalogo: Plan[], sabadoISO: string): Opcion[] {
  const fechas = findeDesdeSabado(sabadoISO);
  const planes = [...catalogo].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const opciones: Opcion[] = [];
  for (const plan of planes) {
    for (const dia of DIAS) {
      const fecha = fechas[dia];
      if (!enTemporada(plan, fecha)) continue;
      const inicios = new Set<number>();
      for (const f of plan.horario[dia]) {
        const hasta = aMinutos(f.hasta);
        for (let ini = Math.ceil(aMinutos(f.desde) / PASO_MIN) * PASO_MIN; ini + plan.duracion_min <= hasta; ini += PASO_MIN)
          inicios.add(ini);
      }
      for (const ini of [...inicios].sort((a, b) => a - b)) opciones.push({ plan, dia, fecha, inicio: deMinutos(ini) });
    }
  }
  return opciones;
}
