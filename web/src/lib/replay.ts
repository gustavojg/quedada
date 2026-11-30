/**
 * Reproducción de la demo grabada de la portada (`content/demo/ejemplo.json`, lo genera `pnpm demo:grabar`),
 * módulo PURO: sin React ni Next, como ./sse.ts; el servidor y los tests pueden importarlo. Emite los
 * `EventoMesa` en orden a un ritmo fijo, sin tocar la API. Los temporizadores son inyectables y `velocidad: 0`
 * lo emite todo de forma síncrona (tests, capturas y `prefers-reduced-motion`).
 */
import type { PlanFinal } from './mesa-estado.js';
import type { EventoMesa } from './sse.js';

/** Espera hasta el primer evento y entre eventos, a velocidad 1. */
export const PRIMERO_MS = 400;
export const HUECO_MS = 600;

/** Forma de `content/demo/ejemplo.json`. */
export interface DemoGrabada {
  sabado: string;
  semilla: number;
  max_rondas: number;
  participantes: { agente_id: string; nombre: string; avatar: string; color: string; orden: number }[];
  eventos: EventoMesa[];
}

export interface OpcionesReproducir {
  /** 1 por defecto; 2 va el doble de rápido; 0 emite todo ya, de forma síncrona. */
  velocidad?: number;
  onFin?: () => void;
  setTimeout?: (fn: () => void, ms: number) => unknown;
  clearTimeout?: (id: unknown) => void;
}

export interface Reproduccion {
  /** Para la emisión; no llama a `onFin`. */
  cancelar(): void;
  /** Vuelve a empezar desde el primer evento. */
  reiniciar(): void;
}

export function reproducir(eventos: readonly EventoMesa[], onEvento: (e: EventoMesa) => void, o: OpcionesReproducir = {}): Reproduccion {
  const velocidad = o.velocidad ?? 1;
  const poner = o.setTimeout ?? ((fn, ms) => globalThis.setTimeout(fn, ms));
  const quitar = o.clearTimeout ?? ((id) => globalThis.clearTimeout(id as ReturnType<typeof setTimeout>));
  let temporizador: unknown = null;
  let i = 0;

  function cancelar() {
    if (temporizador !== null) quitar(temporizador);
    temporizador = null;
  }

  function siguiente() {
    temporizador = null;
    const e = eventos[i++];
    if (!e) return o.onFin?.();
    onEvento(e);
    programar(HUECO_MS);
  }

  function programar(ms: number) {
    if (i >= eventos.length) return o.onFin?.();
    temporizador = poner(siguiente, ms / velocidad);
  }

  function empezar() {
    cancelar();
    i = 0;
    if (velocidad > 0) return programar(PRIMERO_MS);
    for (const e of eventos) onEvento(e);
    i = eventos.length;
    o.onFin?.();
  }

  empezar();
  return { cancelar, reiniciar: empezar };
}

/**
 * Plan final de la demo grabada (el `plan_final` de `content/demo/ejemplo.json`; lo vigila replay.test.ts).
 * Es el billete estático que enseña la portada si el JSON de la demo no carga.
 */
export const PLAN_RESPALDO: PlanFinal = {
  como_llegar:
    'Metro Plaza de España (L2, L3, L10) o Ventura Rodríguez (L3); el cine está en el arranque de la calle Princesa, a dos minutos a pie.',
  coste_pp: 9.8,
  dia: 'sabado',
  duracion_min: 120,
  en_casa: false,
  etiqueta: 'Elegido por votación',
  explicacion: 'es el que menos disgusta al que más disgusta: puntuación mínima 3/10',
  fecha: '2026-11-28',
  hora_inicio: '18:30',
  motivo: 'votacion',
  nombre: 'Cines Renoir Princesa',
  plan_id: 'cines-renoir-princesa',
  plan_tipo: false,
  propuesta_id: 'p15',
  revisado_el: '2026-11-29',
  url_oficial: 'https://www.cinesrenoir.com/cine/cines-princesa/',
  zona: 'Princesa',
};
