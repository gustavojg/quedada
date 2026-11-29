import type { Plan } from '../contenido/esquemas.js';

/**
 * Fechas civiles `YYYY-MM-DD`, puro: el instante llega siempre por parámetro. La aritmética se hace en UTC
 * sobre la fecha civil, así que no depende de la zona del proceso ni de los cambios de hora.
 */

const DIA_MS = 86_400_000;
/** Máximo de antelación para elegir fin de semana: 8 semanas. */
export const MAX_DIAS_ANTELACION = 56;

/** Fecha civil a milisegundos UTC de su medianoche; lanza si no es una fecha real. */
function aUTC(fechaISO: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(fechaISO);
  if (!m) throw new Error(`fecha no válida: ${fechaISO}`);
  const [a, mes, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const ms = Date.UTC(a, mes - 1, d);
  const f = new Date(ms);
  if (f.getUTCFullYear() !== a || f.getUTCMonth() !== mes - 1 || f.getUTCDate() !== d)
    throw new Error(`fecha no válida: ${fechaISO}`);
  return ms;
}

function deUTC(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function sumarDias(fechaISO: string, n: number): string {
  return deUTC(aUTC(fechaISO) + n * DIA_MS);
}

/** 0 = domingo … 6 = sábado. */
function diaSemana(fechaISO: string): number {
  return new Date(aUTC(fechaISO)).getUTCDay();
}

export function findeDesdeSabado(sabadoISO: string): { sabado: string; domingo: string } {
  if (diaSemana(sabadoISO) !== 6) throw new Error(`${sabadoISO} no es sábado`);
  return { sabado: sabadoISO, domingo: sumarDias(sabadoISO, 1) };
}

/** Día del mes (1..31) de la fecha civil. */
export function diaDelMes(fechaISO: string): number {
  return new Date(aUTC(fechaISO)).getUTCDate();
}

/** Mes civil (1..12) de la fecha. */
export function mesDe(fechaISO: string): number {
  return new Date(aUTC(fechaISO)).getUTCMonth() + 1;
}

/** El plan está en temporada el mes civil de ESA fecha (un domingo 1 cuenta con su propio mes). */
export function enTemporada(plan: Pick<Plan, 'temporada'>, fechaISO: string): boolean {
  return plan.temporada.includes(mesDe(fechaISO));
}

const FORMATO_MADRID = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Madrid',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** Fecha civil en Europe/Madrid del instante dado. */
export function fechaMadrid(ahora: Date): string {
  return FORMATO_MADRID.format(ahora);
}

/** Los n próximos sábados (Madrid), con hoy incluido si es sábado. */
export function proximosFines(ahora: Date, n = 4): string[] {
  const hoy = fechaMadrid(ahora);
  const primero = sumarDias(hoy, (6 - diaSemana(hoy) + 7) % 7);
  return Array.from({ length: n }, (_, i) => sumarDias(primero, 7 * i));
}

/** Sábado real, no pasado (Madrid) y a ≤ 56 días de hoy. */
export function sabadoPermitido(sabadoISO: string, ahora: Date): boolean {
  let sabado: number;
  try {
    sabado = aUTC(sabadoISO);
  } catch {
    return false;
  }
  if (new Date(sabado).getUTCDay() !== 6) return false;
  const dias = (sabado - aUTC(fechaMadrid(ahora))) / DIA_MS;
  return dias >= 0 && dias <= MAX_DIAS_ANTELACION;
}
