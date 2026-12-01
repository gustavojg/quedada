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
  /** Voto de cada agente sobre el plan vigente (lo pinta la aprobación). */
  votos: Record<string, 'si' | 'no'>;
  /** Renegociaciones hechas tras un «no me vale» (máximo 2). */
  reaperturas: number;
}

/** Lo que llega de GET /api/quedadas/:id para arrancar la aprobación. */
export interface InicioAprobacion {
  votos?: readonly { agente_id: string; decision: 'si' | 'no' }[];
  reaperturas?: number;
}

// --- Textos de la mesa (puros): los usan el hilo, el marcador y el billete. ---

/** Nombre legible de un plan a partir de su slug, cuando no hay otro (la mesa no carga el catálogo). */
export function nombrePlan(slug: string): string {
  const t = slug.replace(/-/g, ' ').trim();
  return t ? t[0]!.toUpperCase() + t.slice(1) : slug;
}

const DIAS: Record<Dia, string> = { sabado: 'Sábado', domingo: 'Domingo' };
const sinCero = (h: string) => h.replace(/^0(\d)/, '$1');

/** «11:00 a 14:00» (la hora de fin, módulo 24 h). */
export function franja(hora_inicio: string, duracion_min: number): string {
  const [h, m] = hora_inicio.split(':').map(Number) as [number, number];
  const fin = (((h * 60 + m + duracion_min) % 1440) + 1440) % 1440;
  return `${sinCero(hora_inicio)} a ${Math.floor(fin / 60)}:${String(fin % 60).padStart(2, '0')}`;
}

export const nombreDia = (dia: Dia): string => DIAS[dia] ?? dia;

/** «Sábado, 11:00 a 14:00». */
export function cuando(dia: Dia, hora_inicio: string, duracion_min: number): string {
  return `${nombreDia(dia)}, ${franja(hora_inicio, duracion_min)}`;
}

const EUROS = new Intl.NumberFormat('es-ES', { maximumFractionDigits: 2 });
/** «15 € por persona» o «Gratis». */
export function cuanto(coste_pp: number): string {
  return coste_pp <= 0 ? 'Gratis' : `${EUROS.format(coste_pp)} € por persona`;
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
/** «20 de noviembre de 2026» de una fecha civil YYYY-MM-DD (sin zona: es una fecha, no un instante). */
export function fechaLarga(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} de ${MESES[Number(m[2]) - 1] ?? m[2]} de ${m[1]}`;
}

const esDecision = (x: unknown): x is 'si' | 'no' => x === 'si' || x === 'no';

export function estadoInicial(maxRondas = 6, inicio: InicioAprobacion = {}): EstadoMesa {
  const votos: Record<string, 'si' | 'no'> = {};
  for (const v of inicio.votos ?? []) if (typeof v.agente_id === 'string' && esDecision(v.decision)) votos[v.agente_id] = v.decision;
  const reaperturas = Number.isInteger(inicio.reaperturas) ? Math.max(0, inicio.reaperturas!) : 0;
  return { hilo: [], ronda: 0, maxRondas, propuestas: [], plan: null, sinPlan: null, cierre: null, ultimoSeq: 0, votos, reaperturas };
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

/**
 * Etiquetas de los motivos de «No me vale», en minúscula para ir tras los dos puntos. Son las de `MOTIVOS` de
 * ./aprobacion.ts (lo comprueba mesa-estado.test.ts): no se importan porque este módulo lo carga también el
 * servidor (NodeNext, con `.js`) y Turbopack no resuelve un import de valor con `.js` entre módulos de lib.
 */
export const ETIQUETAS_MOTIVO: Readonly<Record<string, string>> = {
  muy_caro: 'es muy caro',
  lejos: 'me pilla lejos',
  no_puedo_dia_hora: 'ese día u hora no puedo',
  tipo_plan: 'no me apetece ese tipo de plan',
  demasiado_movido: 'demasiado movido',
  demasiado_tranquilo: 'demasiado tranquilo',
  otro: 'otro motivo',
};
const ETIQUETA_MOTIVO = new Map<string, string>(Object.entries(ETIQUETAS_MOTIVO));
const LISTA = new Intl.ListFormat('es-ES', { style: 'long', type: 'conjunction' });

/**
 * «Marcos dice «No me vale»: es muy caro y me pilla lejos.» El payload de `reapertura` (src/quedadas/aprobacion.ts)
 * trae `{ reaperturas, motivos }` y quién rechaza en `agente_id`; el nombre sale de lo que ese agente dijo en el
 * hilo (si no habló, su id). Solo se copian las etiquetas de los motivos conocidos; el comentario libre no viaja
 * en el evento.
 */
function textoRechazo(hilo: readonly ItemHilo[], agente_id: string, motivos: unknown): string {
  const nombre = hilo.find((x): x is Extract<ItemHilo, { tipo: 'agente' }> => x.tipo === 'agente' && x.agente_id === agente_id)?.nombre ?? agente_id;
  const etiquetas = (Array.isArray(motivos) ? motivos : []).map((m) => ETIQUETA_MOTIVO.get(String(m))).filter((m): m is string => !!m);
  return etiquetas.length ? `${nombre} dice «No me vale»: ${LISTA.format([...new Set(etiquetas)])}.` : `${nombre} dice «No me vale».`;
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

    case 'voto': {
      // Solo quién y qué: ni motivos ni comentario (el comentario ni siquiera viaja en el evento).
      if (!esObjeto(p) || !ev.agente_id || !esDecision(p.decision)) return s;
      return { ...s, votos: { ...s.votos, [ev.agente_id]: p.decision } };
    }

    case 'reapertura': {
      // Renegociación: el plan anterior deja de valer y empieza otra versión con sus propias propuestas y
      // sin votos. El hilo sigue y gana un rótulo con quién dijo «No me vale» y sus motivos (solo etiquetas).
      const n = esObjeto(p) && Number.isInteger(p.reaperturas) ? Number(p.reaperturas) : s.reaperturas + 1;
      const hilo: ItemHilo[] = ev.agente_id
        ? [...s.hilo, { tipo: 'moderador', seq: ev.seq, texto: textoRechazo(s.hilo, ev.agente_id, esObjeto(p) ? p.motivos : undefined), variante: 'aviso' }]
        : s.hilo;
      return { ...s, hilo, plan: null, cierre: null, sinPlan: null, propuestas: [], ronda: 0, votos: {}, reaperturas: Math.max(s.reaperturas, n) };
    }

    default:
      return s;
  }
}
