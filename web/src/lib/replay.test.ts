import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { aplicar, estadoInicial, type EstadoMesa } from './mesa-estado.js';
import { HUECO_MS, PLAN_RESPALDO, PRIMERO_MS, reproducir, type DemoGrabada } from './replay.js';
import type { EventoMesa } from './sse.js';

const DEMO = JSON.parse(readFileSync(new URL('../../../content/demo/ejemplo.json', import.meta.url), 'utf8')) as DemoGrabada;

const ev = (seq: number): EventoMesa => ({ seq, tipo: 'moderador', ronda: 1, version_plan: 0, agente_id: null, payload: { texto: `t${seq}` }, creado_el: '' });
const TRES = [ev(1), ev(2), ev(3)];

/** Reloj falso: guarda los temporizadores y los dispara a mano en orden de tiempo. */
function reloj() {
  let ahora = 0;
  let sig = 1;
  const pendientes = new Map<number, { en: number; fn: () => void }>();
  return {
    setTimeout: (fn: () => void, ms: number) => {
      const id = sig++;
      pendientes.set(id, { en: ahora + ms, fn });
      return id;
    },
    clearTimeout: (id: unknown) => void pendientes.delete(id as number),
    ahora: () => ahora,
    pendientes: () => pendientes.size,
    /** Dispara el próximo temporizador y devuelve cuánto esperó. */
    avanzar() {
      const [id, t] = [...pendientes.entries()].sort((a, b) => a[1].en - b[1].en)[0]!;
      pendientes.delete(id);
      const espera = t.en - ahora;
      ahora = t.en;
      t.fn();
      return espera;
    },
  };
}

describe('reproducir', () => {
  it('el primer evento sale a ≤ 500 ms y cada hueco es ≤ 700 ms', () => {
    expect(PRIMERO_MS).toBeLessThanOrEqual(500);
    expect(HUECO_MS).toBeLessThanOrEqual(700);
    const r = reloj();
    const vistos: number[] = [];
    const tiempos: number[] = [];
    let fin = false;
    reproducir(TRES, (e) => (vistos.push(e.seq), tiempos.push(r.ahora())), { setTimeout: r.setTimeout, clearTimeout: r.clearTimeout, onFin: () => (fin = true) });
    expect(vistos).toEqual([]);
    while (r.pendientes()) expect(r.avanzar()).toBeLessThanOrEqual(700);
    expect(vistos).toEqual([1, 2, 3]);
    expect(tiempos[0]).toBeLessThanOrEqual(500);
    for (let i = 1; i < tiempos.length; i++) expect(tiempos[i]! - tiempos[i - 1]!).toBeLessThanOrEqual(700);
    expect(fin).toBe(true);
  });

  it('con velocidad 0 emite todo en orden y de forma síncrona, y llama a onFin', () => {
    const vistos: number[] = [];
    let fin = false;
    reproducir(TRES, (e) => vistos.push(e.seq), { velocidad: 0, onFin: () => (fin = true) });
    expect(vistos).toEqual([1, 2, 3]);
    expect(fin).toBe(true);
  });

  it('la velocidad acorta los huecos', () => {
    const r = reloj();
    reproducir(TRES, () => {}, { velocidad: 2, setTimeout: r.setTimeout, clearTimeout: r.clearTimeout });
    expect(r.avanzar()).toBe(PRIMERO_MS / 2);
    expect(r.avanzar()).toBe(HUECO_MS / 2);
  });

  it('cancelar() detiene la emisión y no llama a onFin', () => {
    const r = reloj();
    const vistos: number[] = [];
    let fin = false;
    const rep = reproducir(TRES, (e) => vistos.push(e.seq), { setTimeout: r.setTimeout, clearTimeout: r.clearTimeout, onFin: () => (fin = true) });
    r.avanzar();
    rep.cancelar();
    expect(r.pendientes()).toBe(0);
    expect(vistos).toEqual([1]);
    expect(fin).toBe(false);
  });

  it('reiniciar() vuelve a empezar desde el primer evento', () => {
    const r = reloj();
    const vistos: number[] = [];
    const rep = reproducir(TRES, (e) => vistos.push(e.seq), { setTimeout: r.setTimeout, clearTimeout: r.clearTimeout });
    r.avanzar();
    r.avanzar();
    rep.reiniciar();
    expect(r.pendientes()).toBe(1);
    while (r.pendientes()) r.avanzar();
    expect(vistos).toEqual([1, 2, 1, 2, 3]);
  });

  it('reiniciar() con velocidad 0 vuelve a emitir todo de forma síncrona', () => {
    const vistos: number[] = [];
    let fines = 0;
    const rep = reproducir(TRES, (e) => vistos.push(e.seq), { velocidad: 0, onFin: () => fines++ });
    rep.reiniciar();
    expect(vistos).toEqual([1, 2, 3, 1, 2, 3]);
    expect(fines).toBe(2);
  });

  it('los eventos de content/demo/ejemplo.json llevan a un plan y al cierre', () => {
    let s: EstadoMesa = estadoInicial(DEMO.max_rondas);
    reproducir(DEMO.eventos, (e) => (s = aplicar(s, e)), { velocidad: 0 });
    expect(s.plan).not.toBeNull();
    expect(s.cierre).not.toBeNull();
    expect(s.hilo.some((i) => i.tipo === 'agente')).toBe(true);
  });

  it('PLAN_RESPALDO es el plan final de la demo grabada (el billete si el JSON no carga)', () => {
    const plan = DEMO.eventos.find((e) => e.tipo === 'plan_final')!.payload;
    expect(PLAN_RESPALDO).toEqual(plan);
  });
});
