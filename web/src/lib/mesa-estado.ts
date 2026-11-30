/**
 * Estado de la mesa a partir de los eventos de la negociación, módulo PURO: sin React ni Next. Los tipos de
 * payload son los que emite `src/moderador/negociacion.ts`. `aplicar` es un reducer puro (no muta su
 * entrada) e idempotente por `seq`: el GET inicial y el SSE pueden solaparse sin duplicar nada.
 * Nunca copia campos que no conoce del payload (p. ej. preferencias): la mesa no las muestra jamás.
 */
import type { EventoMesa } from './sse.js';

export type Dia = 'sabado' | 'domingo';

export interface Opcion {
  plan_id: string;
  plan_id_2?: string;
  dia: Dia;
  hora_inicio: string;
  duracion_min: number;
  coste_pp: number;
  zona: string;
}

export type Puntuacion = { propuesta_id: string; puntos: number; motivo: string } | { propuesta_id: string; veto: string; motivo?: string };
export type Decision = { tipo: 'acepta'; propuesta_id: string } | { tipo: 'contraoferta' } | { tipo: 'rechaza' };

export interface PayloadAgente {
  nombre: string;
  voz: string;
  opcion?: Opcion;
  propuesta_id?: string;
  puntuaciones: Puntuacion[];
  decision: Decision;
}
export interface Choque {
  a: string;
  b: string;
}
export interface PayloadModerador {
  texto: string;
  resumen?: string;
  choques?: Choque[];
}
/** Payload de `plan_final` (campos de `publicarPlan`). */
export interface PlanFinal {
  plan_id: string;
  plan_id_2?: string;
  dia: Dia;
  fecha: string;
  hora_inicio: string;
  duracion_min: number;
  coste_pp: number;
  zona: string;
  nombre: string;
  como_llegar: string;
  url_oficial?: string;
  busqueda_sugerida?: string;
  en_casa: boolean;
  plan_tipo: boolean;
  revisado_el: string;
  motivo: 'acuerdo' | 'votacion';
  propuesta_id: string | null;
  etiqueta?: string;
  explicacion?: string;
}
export interface PayloadCierre {
  estado: string;
  motivo: string;
}

export type VarianteRotulo = 'ronda' | 'acuerdo' | 'votacion' | 'aviso';

export type ItemHilo =
  | { tipo: 'moderador'; seq: number; texto: string; variante: VarianteRotulo }
  | {
      tipo: 'agente';
      seq: number;
      agente_id: string;
      nombre: string;
      voz: string;
      hora: string;
      propuesta?: { id: string; opcion: Opcion };
      decision: Decision;
    };

/** Puntuación de un agente a una propuesta: cifra 0-10 o veto con su categoría. */
export type Nota = number | { veto: string; motivo?: string };

export interface PropuestaMesa {
  id: string;
  autores: string[];
  opcion: Opcion;
  puntuaciones: Record<string, Nota>;
  viva: boolean;
}

export interface SinPlanInfo {
  texto: string;
  resumen?: string;
  choques: Choque[];
}

export interface EstadoMesa {
  hilo: ItemHilo[];
  ronda: number;
  maxRondas: number;
  propuestas: PropuestaMesa[];
  plan: PlanFinal | null;
  sinPlan: SinPlanInfo | null;
  cierre: PayloadCierre | null;
  ultimoSeq: number;
}

export function estadoInicial(maxRondas = 6): EstadoMesa {
  return { hilo: [], ronda: 0, maxRondas, propuestas: [], plan: null, sinPlan: null, cierre: null, ultimoSeq: 0 };
}

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null;
const texto = (x: unknown): string => (typeof x === 'string' ? x : '');

/** Copia solo los campos conocidos de la opción. */
function limpiarOpcion(o: unknown): Opcion | undefined {
  if (!esObjeto(o) || typeof o.plan_id !== 'string') return undefined;
  return {
    plan_id: o.plan_id,
    ...(typeof o.plan_id_2 === 'string' ? { plan_id_2: o.plan_id_2 } : {}),
    dia: o.dia === 'domingo' ? 'domingo' : 'sabado',
    hora_inicio: texto(o.hora_inicio),
    duracion_min: Number(o.duracion_min) || 0,
    coste_pp: Number(o.coste_pp) || 0,
    zona: texto(o.zona),
  };
}

function limpiarDecision(d: unknown): Decision {
  if (esObjeto(d) && d.tipo === 'acepta' && typeof d.propuesta_id === 'string') return { tipo: 'acepta', propuesta_id: d.propuesta_id };
  if (esObjeto(d) && d.tipo === 'contraoferta') return { tipo: 'contraoferta' };
  return { tipo: 'rechaza' };
}

const CAMPOS_PLAN = [
  'plan_id', 'plan_id_2', 'dia', 'fecha', 'hora_inicio', 'duracion_min', 'coste_pp', 'zona', 'nombre', 'como_llegar',
  'url_oficial', 'busqueda_sugerida', 'en_casa', 'plan_tipo', 'revisado_el', 'motivo', 'propuesta_id', 'etiqueta', 'explicacion',
] as const;

/** El plan con solo sus campos conocidos. */
export function limpiarPlan(p: unknown): PlanFinal | null {
  if (!esObjeto(p) || typeof p.nombre !== 'string') return null;
  const plan: Record<string, unknown> = {};
  for (const k of CAMPOS_PLAN) if (p[k] !== undefined) plan[k] = p[k];
  plan.motivo = p.motivo === 'votacion' ? 'votacion' : 'acuerdo';
  plan.en_casa = p.en_casa === true;
  plan.plan_tipo = p.plan_tipo === true;
  plan.propuesta_id = typeof p.propuesta_id === 'string' ? p.propuesta_id : null;
  return plan as unknown as PlanFinal;
}

/** «HH:MM» de la hora del evento (Madrid), para la burbuja. */
function horaDe(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('es-ES', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Madrid' }).format(d);
}

function variante(t: string): VarianteRotulo {
  if (/ no responde\.?$/.test(t)) return 'aviso';
  return 'ronda';
}

export function aplicar(estado: EstadoMesa, ev: EventoMesa): EstadoMesa {
  if (ev.seq <= estado.ultimoSeq) return estado;
  const s: EstadoMesa = { ...estado, ultimoSeq: ev.seq, ronda: Math.max(estado.ronda, ev.ronda) };
  const p = ev.payload;

  switch (ev.tipo) {
    case 'moderador': {
      if (!esObjeto(p)) return s;
      const t = texto(p.texto);
      if (Array.isArray(p.choques)) {
        const choques = p.choques.filter(esObjeto).map((c) => ({ a: texto(c.a), b: texto(c.b) }));
        return { ...s, sinPlan: { texto: t, ...(typeof p.resumen === 'string' ? { resumen: p.resumen } : {}), choques } };
      }
      return { ...s, hilo: [...s.hilo, { tipo: 'moderador', seq: ev.seq, texto: t, variante: variante(t) }] };
    }

    case 'agente': {
      if (!esObjeto(p) || !ev.agente_id) return s;
      const autor = ev.agente_id;
      const propuestas = s.propuestas.map((x) => ({ ...x, puntuaciones: { ...x.puntuaciones }, autores: [...x.autores] }));
      for (const n of Array.isArray(p.puntuaciones) ? p.puntuaciones.filter(esObjeto) : []) {
        const v = propuestas.find((x) => x.id === n.propuesta_id);
        if (!v || !v.viva || v.autores.includes(autor)) continue;
        if (typeof n.veto === 'string') {
          v.puntuaciones[autor] = { veto: n.veto, ...(typeof n.motivo === 'string' ? { motivo: n.motivo } : {}) };
          v.viva = false;
        } else if (typeof n.puntos === 'number') v.puntuaciones[autor] = n.puntos;
      }
      const opcion = limpiarOpcion(p.opcion);
      const pid = typeof p.propuesta_id === 'string' ? p.propuesta_id : undefined;
      if (opcion && pid) {
        const ya = propuestas.find((x) => x.id === pid);
        if (ya) {
          if (!ya.autores.includes(autor)) ya.autores.push(autor);
        } else propuestas.push({ id: pid, autores: [autor], opcion, puntuaciones: {}, viva: true });
      }
      const item: ItemHilo = {
        tipo: 'agente',
        seq: ev.seq,
        agente_id: autor,
        nombre: texto(p.nombre) || autor,
        voz: texto(p.voz),
        hora: horaDe(ev.creado_el),
        ...(opcion && pid ? { propuesta: { id: pid, opcion } } : {}),
        decision: limpiarDecision(p.decision),
      };
      return { ...s, propuestas, hilo: [...s.hilo, item] };
    }

    case 'descartado': {
      if (!esObjeto(p) || typeof p.propuesta_id !== 'string') return s;
      return { ...s, propuestas: s.propuestas.map((x) => (x.id === p.propuesta_id ? { ...x, viva: false } : x)) };
    }

    case 'plan_final': {
      const plan = limpiarPlan(p);
      if (!plan) return s;
      const rotulo: ItemHilo =
        plan.motivo === 'votacion'
          ? { tipo: 'moderador', seq: ev.seq, texto: 'Elegido por votación.', variante: 'votacion' }
          : { tipo: 'moderador', seq: ev.seq, texto: `Acuerdo en la ronda ${s.ronda}.`, variante: 'acuerdo' };
      return { ...s, plan, hilo: [...s.hilo, rotulo] };
    }

    case 'cierre': {
      if (!esObjeto(p)) return s;
      return { ...s, cierre: { estado: texto(p.estado), motivo: texto(p.motivo) } };
    }

    case 'reapertura':
      // Renegociación: el plan anterior deja de valer y empieza otra versión con sus propias propuestas.
      return { ...s, plan: null, cierre: null, sinPlan: null, propuestas: [], ronda: 0 };

    default:
      // `voto`: lo pinta la aprobación (corte «aprobar-y-cerrar»).
      return s;
  }
}
