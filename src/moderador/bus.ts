import type { DatabaseSync } from 'node:sqlite';
import { insertarEvento, type Evento } from '../quedadas/repo.js';

/**
 * Emisor en memoria por quedada (ADR 0005): el SSE se suscribe y la negociación publica. La fuente de verdad
 * es la tabla `evento`; el bus solo avisa de lo nuevo.
 */
export interface Bus {
  /** Devuelve la función para desuscribirse. */
  suscribir(quedadaId: string, fn: (ev: Evento) => void): () => void;
  publicar(ev: Evento): void;
  /** Suscriptores activos de una quedada (para comprobar que el SSE se desuscribe). */
  suscriptores(quedadaId: string): number;
}

export function crearBus(): Bus {
  const subs = new Map<string, Set<(ev: Evento) => void>>();
  return {
    suscribir(quedadaId, fn) {
      let set = subs.get(quedadaId);
      if (!set) subs.set(quedadaId, (set = new Set()));
      // Envoltorio propio: suscribir dos veces la misma función cuenta como dos suscripciones.
      const f = (ev: Evento) => fn(ev);
      set.add(f);
      return () => {
        set.delete(f);
        if (set.size === 0 && subs.get(quedadaId) === set) subs.delete(quedadaId);
      };
    },
    suscriptores: (quedadaId) => subs.get(quedadaId)?.size ?? 0,
    publicar(ev) {
      for (const fn of [...(subs.get(ev.quedada_id) ?? [])]) {
        try {
          fn(ev);
        } catch {
          // Un suscriptor roto (p. ej. un SSE cerrado) no corta la negociación ni a los demás.
        }
      }
    },
  };
}

/**
 * Escribe el evento y solo lo publica si la fila es nueva: al reanudar una negociación, los eventos ya
 * guardados se reproducen sin duplicarse en la BD ni en los suscriptores. Devuelve si era nuevo.
 */
export function emitir(db: DatabaseSync, bus: Bus, ev: Evento): boolean {
  const nuevo = insertarEvento(db, ev);
  if (nuevo) bus.publicar(ev);
  return nuevo;
}
