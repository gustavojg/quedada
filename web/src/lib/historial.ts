/**
 * Vista de una fila del historial (docs/design/mockups/historial.html), módulo PURO: sin React ni Next. Lo que
 * pinta cada fila sale de GET /api/quedadas (`FilaHistorial` de ./api.ts): fecha corta, quién se sentó, el plan,
 * cómo acabó (texto, icono y tono: nunca solo color) y los datos de la mini línea de rondas.
 */
import type { EstadoQuedada, FilaHistorial } from './api.js';

export type IconoEstado = 'i-check' | 'i-reloj' | 'i-cerrar';
export type TonoEstado = 'ok' | 'falta';
export interface EstadoVista {
  texto: string;
  icono: IconoEstado;
  tono: TonoEstado;
}
/** Lo que espera `LineaRondas` de web/src/ui/Marcador.tsx. */
export type FinalFila = 'acuerdo' | 'votacion' | 'sin_plan' | null;

export interface VistaFila {
  id: string;
  href: string;
  /** «Sáb 28 nov». */
  fecha: string;
  /** YYYY-MM-DD, para `<time datetime>`. */
  fechaIso: string;
  titulo: string;
  /** «Lucía, Marcos y Dani». */
  nombres: string;
  participantes: { agente_id: string; nombre: string; avatar: string }[];
  estado: EstadoVista;
  rondas: { ronda: number; maxRondas: number; final: FinalFila };
}

const ESTADOS: Record<EstadoQuedada, EstadoVista> = {
  aprobada: { texto: 'Aprobada', icono: 'i-check', tono: 'ok' },
  negociando: { texto: 'Pendiente', icono: 'i-reloj', tono: 'falta' },
  esperando_aprobaciones: { texto: 'Pendiente', icono: 'i-reloj', tono: 'falta' },
  sin_acuerdo: { texto: 'Sin acuerdo', icono: 'i-cerrar', tono: 'falta' },
  cancelada: { texto: 'Cancelada', icono: 'i-cerrar', tono: 'falta' },
};

export function estadoTexto(estado: EstadoQuedada): EstadoVista {
  return { ...(ESTADOS[estado] ?? ESTADOS.negociando) };
}

// `nombreDia` y `fechaLarga` de ./mesa-estado.ts dan «Sábado» y «28 de noviembre de 2026»: la fila necesita la
// forma corta, así que se formatea aquí con Intl, en es-ES y la zona de Madrid.
const CORTA = new Intl.DateTimeFormat('es-ES', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'Europe/Madrid' });
const LISTA = new Intl.ListFormat('es-ES', { style: 'long', type: 'conjunction' });
const mayuscula = (s: string) => (s ? s[0]!.toUpperCase() + s.slice(1) : s);

/** «Sáb 28 nov» de una fecha civil YYYY-MM-DD (al mediodía, para que la zona no cambie el día). */
export function fechaCorta(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12));
  const partes = CORTA.formatToParts(d);
  const de = (t: Intl.DateTimeFormatPartTypes) => (partes.find((p) => p.type === t)?.value ?? '').replace(/\.$/, '');
  return `${mayuscula(de('weekday'))} ${de('day')} ${de('month')}`;
}

export function vistaFila(f: FilaHistorial): VistaFila {
  const participantes = [...f.participantes]
    .sort((a, b) => a.orden - b.orden)
    .map((p) => ({ agente_id: p.agente_id, nombre: p.nombre, avatar: p.avatar }));
  const fechaIso = (f.plan?.fecha ?? f.sabado).slice(0, 10);
  const final: FinalFila = f.plan ? f.plan.motivo : f.estado === 'sin_acuerdo' ? 'sin_plan' : null;
  return {
    id: f.id,
    href: `/historial/${encodeURIComponent(f.id)}/`,
    fecha: fechaCorta(fechaIso),
    fechaIso,
    titulo: f.plan?.nombre ?? (f.estado === 'cancelada' ? 'Cancelada' : 'Sin plan'),
    nombres: LISTA.format(participantes.map((p) => p.nombre)),
    participantes,
    estado: estadoTexto(f.estado),
    rondas: { ronda: f.rondas, maxRondas: f.max_rondas, final },
  };
}
