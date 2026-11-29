import type { Dia, Franja, Preferencias, Temporal } from '../contenido/esquemas.js';
import { aMinutos, deMinutos, type Opcion } from './opciones.js';

/**
 * Filtro duro del motor (ADR 0003): líneas rojas, presupuesto, franjas y temporales duras. Puro: sin BD, red ni
 * reloj, y solo lee el plan de `opcion`. Los nombres de categoría son contrato para sus consumidores (rechazo,
 * guardia del moderador, UI): no se renombran sin migrarlos.
 */
export const CATEGORIAS = [
  'distancia_max',
  'sin_coche',
  'tipos_excluidos',
  'coste_max',
  'ambiente_obligatorio',
  'presupuesto',
  'franja',
  'temporal_excluir_opcion',
  'temporal_coste',
  'temporal_trayecto',
  'temporal_franja',
  'temporal_tipo',
] as const;
export type Categoria = (typeof CATEGORIAS)[number];

export type Violacion = { categoria: Categoria; detalle: string };
export type Resultado = { ok: true } | { ok: false; violaciones: Violacion[] };

/** Números en formato español: 7.5 → «7,5». */
export function num(n: number): string {
  return String(n).replace('.', ',');
}

type Tramo = { desde: number; hasta: number };

const aTramos = (franjas: Franja[]): Tramo[] => franjas.map((f) => ({ desde: aMinutos(f.desde), hasta: aMinutos(f.hasta) }));

const cabe = (ini: number, fin: number, tramos: Tramo[]) => tramos.some((t) => t.desde <= ini && fin <= t.hasta);

/** Resta `quitar` de cada tramo; un tramo quitado del medio parte el tramo en dos. */
function restar(tramos: Tramo[], quitar: Tramo): Tramo[] {
  return tramos.flatMap((t) => {
    if (quitar.hasta <= t.desde || t.hasta <= quitar.desde) return [t];
    const partes: Tramo[] = [];
    if (t.desde < quitar.desde) partes.push({ desde: t.desde, hasta: quitar.desde });
    if (quitar.hasta < t.hasta) partes.push({ desde: quitar.hasta, hasta: t.hasta });
    return partes;
  });
}

const DIA_TEXTO: Record<Dia, string> = { sabado: 'sábado', domingo: 'domingo' };

/**
 * Texto breve de lo que impone una categoría a una persona, con el valor de su línea roja o temporal
 * («coste máx. 10 €», «solo exterior»…). Lo usa el resumen de `factibilidad.ts`.
 */
export function textoCategoria(categoria: Categoria, prefs: Preferencias, temporales: Temporal[] = []): string {
  const lr = prefs.lineas_rojas;
  const min = (xs: number[]) => num(Math.min(...xs));
  switch (categoria) {
    case 'distancia_max':
      return `trayecto máx. ${min(lr.flatMap((l) => (l.tipo === 'distancia_max' ? [l.minutos] : [])))} min`;
    case 'sin_coche':
      return 'sin coche';
    case 'tipos_excluidos':
      return `sin ${[...new Set(lr.flatMap((l) => (l.tipo === 'tipos_excluidos' ? l.tipos : [])))].join(', ')}`;
    case 'coste_max':
      return `coste máx. ${min(lr.flatMap((l) => (l.tipo === 'coste_max' ? [l.euros] : [])))} €`;
    case 'ambiente_obligatorio': {
      const l = lr.find((x) => x.tipo === 'ambiente_obligatorio');
      return `solo ${l && l.tipo === 'ambiente_obligatorio' ? l.ambiente : 'un ambiente'}`;
    }
    case 'presupuesto':
      return `presupuesto ${num(prefs.presupuesto_max)} €`;
    case 'franja':
      return 'franjas';
    case 'temporal_excluir_opcion':
      return 'no ese plan/hora';
    case 'temporal_coste':
      return `hoy máx. ${min(temporales.flatMap((t) => (t.tipo === 'coste_max' ? [t.euros] : [])))} €`;
    case 'temporal_trayecto':
      return `hoy trayecto máx. ${min(temporales.flatMap((t) => (t.tipo === 'trayecto_max' ? [t.minutos] : [])))} min`;
    case 'temporal_franja':
      return 'hoy sin ese tramo';
    case 'temporal_tipo':
      return `hoy sin ${[...new Set(temporales.flatMap((t) => (t.tipo === 'excluir_tipo' ? [t.tipo_plan] : [])))].join(', ')}`;
  }
}

/** Comprueba la opción contra las preferencias y temporales de UNA persona. Devuelve todas las violaciones. */
export function cumple(opcion: Opcion, prefs: Preferencias, temporales: Temporal[] = []): Resultado {
  const { plan, dia, inicio } = opcion;
  const ini = aMinutos(inicio);
  const fin = ini + plan.duracion_min;
  const v: Violacion[] = [];
  const lineas = prefs.lineas_rojas;

  for (const l of lineas)
    if (l.tipo === 'distancia_max' && plan.trayecto_min > l.minutos)
      v.push({ categoria: 'distancia_max', detalle: `trayecto ${num(plan.trayecto_min)} min > máx. ${num(l.minutos)} min` });
  for (const l of lineas)
    if (l.tipo === 'sin_coche' && plan.requiere_coche) v.push({ categoria: 'sin_coche', detalle: 'requiere coche' });
  for (const l of lineas)
    if (l.tipo === 'tipos_excluidos' && l.tipos.includes(plan.tipo))
      v.push({ categoria: 'tipos_excluidos', detalle: `tipo «${plan.tipo}» excluido` });
  for (const l of lineas)
    if (l.tipo === 'coste_max' && plan.coste_pp > l.euros)
      v.push({ categoria: 'coste_max', detalle: `coste ${num(plan.coste_pp)} € > máx. ${num(l.euros)} €` });
  for (const l of lineas)
    if (l.tipo === 'ambiente_obligatorio' && plan.ambiente !== l.ambiente)
      v.push({ categoria: 'ambiente_obligatorio', detalle: `ambiente ${plan.ambiente}, se exige ${l.ambiente}` });

  if (plan.coste_pp > prefs.presupuesto_max)
    v.push({ categoria: 'presupuesto', detalle: `coste ${num(plan.coste_pp)} € > presupuesto ${num(prefs.presupuesto_max)} €` });

  const tramo = `${DIA_TEXTO[dia]} ${inicio}-${deMinutos(fin)}`;
  const tramosDia = aTramos(prefs.franjas[dia]);
  const cabeEnFranjas = cabe(ini, fin, tramosDia);
  if (!cabeEnFranjas) v.push({ categoria: 'franja', detalle: `${tramo} fuera de sus franjas` });

  for (const t of temporales)
    if (t.tipo === 'excluir_opcion' && t.plan_id === plan.id && t.dia === dia && t.hora === inicio)
      v.push({ categoria: 'temporal_excluir_opcion', detalle: `descartado ${plan.id} el ${DIA_TEXTO[dia]} a las ${inicio}` });
  for (const t of temporales)
    if (t.tipo === 'coste_max' && plan.coste_pp > t.euros)
      v.push({ categoria: 'temporal_coste', detalle: `coste ${num(plan.coste_pp)} € > hoy máx. ${num(t.euros)} €` });
  for (const t of temporales)
    if (t.tipo === 'trayecto_max' && plan.trayecto_min > t.minutos)
      v.push({ categoria: 'temporal_trayecto', detalle: `trayecto ${num(plan.trayecto_min)} min > hoy máx. ${num(t.minutos)} min` });
  if (cabeEnFranjas) {
    let quedan = tramosDia;
    for (const t of temporales)
      if (t.tipo === 'quitar_franja' && t.dia === dia) quedan = restar(quedan, { desde: aMinutos(t.desde), hasta: aMinutos(t.hasta) });
    if (!cabe(ini, fin, quedan)) v.push({ categoria: 'temporal_franja', detalle: `${tramo} en un tramo quitado hoy` });
  }
  for (const t of temporales)
    if (t.tipo === 'excluir_tipo' && plan.tipo === t.tipo_plan)
      v.push({ categoria: 'temporal_tipo', detalle: `tipo «${plan.tipo}» excluido hoy` });

  return v.length === 0 ? { ok: true } : { ok: false, violaciones: v };
}
