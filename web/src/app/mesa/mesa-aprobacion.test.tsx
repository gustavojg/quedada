import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ReactElement } from 'react';
import { prerender } from 'react-dom/static';
import { describe, expect, it, vi } from 'vitest';
import * as api from '../../lib/api';
import type { Fetch, QuedadaVista } from '../../lib/api';
import { borrarEnlaces, claveEnlaces, guardarEnlaces, leerEnlaces } from '../../lib/aprobacion';
import { aplicar, estadoInicial, type EstadoMesa, type PlanFinal } from '../../lib/mesa-estado';
import { abrirMesa, type EventoMesa } from '../../lib/sse';
import { alEventoAprobacion, cargarUiFinal, FinalMesa, votarDesdeMesa } from './MesaIsla';

// vitest corre desde web/.
const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const html = async (el: ReactElement) => new Response((await prerender(el)).prelude).text();

/** EventSource falso (como el de web/src/lib/sse.test.ts): el test emite los eventos a mano. */
class FalsoES {
  static instancias: FalsoES[] = [];
  readyState = 1;
  oyentes = new Map<string, ((e: { data: string; lastEventId: string }) => void)[]>();
  enviados: string[] = [];
  constructor(public url: string) {
    FalsoES.instancias.push(this);
  }
  addEventListener(tipo: string, fn: (e: { data: string; lastEventId: string }) => void) {
    this.oyentes.set(tipo, [...(this.oyentes.get(tipo) ?? []), fn]);
  }
  close() {
    this.readyState = 2;
  }
  emitir(ev: Omit<EventoMesa, 'creado_el'>) {
    const data = JSON.stringify({ ...ev, creado_el: '2026-11-28T12:00:00Z' });
    this.enviados.push(data);
    for (const fn of this.oyentes.get(ev.tipo) ?? []) fn({ data, lastEventId: String(ev.seq) });
  }
}

const plan: PlanFinal = {
  plan_id: 'matadero',
  dia: 'sabado',
  fecha: '2026-11-28',
  hora_inicio: '13:00',
  duracion_min: 270,
  coste_pp: 14,
  zona: 'Matadero Madrid',
  nombre: 'Matadero, Madrid Río y vermú en Lavapiés',
  como_llegar: 'Metro L3, Legazpi',
  en_casa: false,
  plan_tipo: false,
  revisado_el: '2026-11-20',
  motivo: 'acuerdo',
  propuesta_id: 'p1',
};
const participantes = [
  { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '', orden: 0, local: true, temporales: [] },
  { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos', color: '', orden: 1, local: true, temporales: [] },
];
const quedada = (extra: Partial<QuedadaVista> = {}): QuedadaVista => ({
  id: 'q1',
  sabado: '2026-11-28',
  estado: 'esperando_aprobaciones',
  motivo_cierre: 'acuerdo',
  version_plan: 1,
  reaperturas: 0,
  rapida: true,
  max_rondas: 6,
  plan_final: plan,
  puede_votar_en_mesa: true,
  votos: [],
  participantes,
  ...extra,
});
const TOKEN = 'tokSECRETO_abc-123';

/** Mesa con SSE simulado: abre el flujo con el reducer real y deja emitir eventos. */
function mesa(q: QuedadaVista) {
  FalsoES.instancias = [];
  let estado: EstadoMesa = estadoInicial(q.max_rondas, { votos: q.votos, reaperturas: q.reaperturas });
  const efectos: EventoMesa[] = [];
  abrirMesa(q.id, {
    EventSource: FalsoES,
    programar: () => {},
    onEvento: (ev) => {
      estado = aplicar(estado, ev);
      efectos.push(ev);
    },
  });
  const es = FalsoES.instancias[0]!;
  let seq = 0;
  const emitir = (tipo: EventoMesa['tipo'], payload: unknown, agente_id: string | null = null, version_plan = 1) =>
    es.emitir({ seq: ++seq, tipo, ronda: tipo === 'plan_final' || tipo === 'cierre' ? 2 : 0, version_plan, agente_id, payload });
  emitir('plan_final', plan);
  emitir('cierre', { estado: 'esperando_aprobaciones', motivo: 'acuerdo' });
  return { es, emitir, estado: () => estado, efectos };
}

const pintar = async (q: QuedadaVista, e: EstadoMesa, onVotar = async () => ({ tipo: 'ok' }) as api.ResultadoVotar) =>
  html(<FinalMesa id={q.id} q={q} e={e} ui={await cargarUiFinal()} onVotar={onVotar} />);

describe('la mesa con la aprobación', () => {
  it('(a) tras el plan final: «Falta su voto» por agente; con puede_votar_en_mesa:false, ningún «Me vale»', async () => {
    const q = quedada({ puede_votar_en_mesa: false });
    const m = mesa(q);
    const h = await pintar(q, m.estado());
    expect(h).toContain('sf-billete');
    expect(h.match(/Falta su voto/g)).toHaveLength(2);
    expect(h).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale/);
    // El flujo sigue abierto mientras se espera el voto: los `voto` llegan en directo.
    expect(m.es.readyState).toBe(1);
    const conVoto = await pintar(quedada(), m.estado());
    expect(conVoto).toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale<\/button>/);
    expect(conVoto).toContain('Generar enlaces');
  });

  it('tras releer la quedada por un 409, «No me vale» usa las reaperturas releídas aunque el SSE no las traiga', async () => {
    const q = quedada({ reaperturas: 2 });
    const e: EstadoMesa = { ...mesa(quedada()).estado(), reaperturas: 1 };
    const h = await pintar(q, e);
    expect(h).toMatch(/<button[^>]*disabled[^>]*>(?:(?!<\/button>)[\s\S])*No me vale<\/button>/);
    expect(h).toContain('Ya se ha renegociado dos veces: solo queda decir si te vale.');
  });

  it('(b) un `voto` por SSE pasa la tarjeta a «Ha aprobado» sin recargar', async () => {
    const q = quedada();
    const m = mesa(q);
    m.emitir('voto', { decision: 'si' }, 'lucia');
    const h = await pintar(q, m.estado());
    expect(h).toContain('Ha aprobado');
    expect(h.match(/Falta su voto/g)).toHaveLength(1);
    expect(h).toContain('Ha aprobado Lucía · Falta Marcos');
  });

  it('(c) «Me vale» hace POST /api/quedadas/<id>/votos con {agente_id, decision} y sin token', async () => {
    const llamadas: { url: string; init?: RequestInit }[] = [];
    const f: Fetch = async (url, init) => {
      llamadas.push({ url, init });
      return new Response(JSON.stringify({ estado: 'esperando_aprobaciones', reabre: false }), { status: 200 });
    };
    const releer = vi.fn(async () => {});
    const r = await votarDesdeMesa('q1', 'lucia', 'si', undefined, { votar: (id, ag, d, m) => api.votarEnMesa(id, ag, d, m, f), releer });
    expect(r).toEqual({ tipo: 'ok' });
    expect(llamadas).toHaveLength(1);
    expect(llamadas[0]!.url).toBe('/api/quedadas/q1/votos');
    expect(JSON.parse(String(llamadas[0]!.init?.body))).toEqual({ agente_id: 'lucia', decision: 'si' });
    expect(new Headers(llamadas[0]!.init?.headers).get('authorization')).toBeNull();
    // El resultado no se aplica a mano (llega por SSE): solo un 409 relee la quedada.
    expect(releer).not.toHaveBeenCalled();
    const conflicto: Fetch = async () => new Response(JSON.stringify({ error: 'ya votó esta versión del plan' }), { status: 409 });
    expect(await votarDesdeMesa('q1', 'lucia', 'si', undefined, { votar: (id, ag, d, m) => api.votarEnMesa(id, ag, d, m, conflicto), releer })).toEqual({ tipo: 'ya_voto' });
    expect(releer).toHaveBeenCalledOnce();
  });

  it('(d) una `reapertura` retira el billete, vacía los votos, borra los enlaces guardados y relee la quedada', async () => {
    const q = quedada();
    const m = mesa(q);
    m.emitir('voto', { decision: 'si' }, 'lucia');
    m.emitir('voto', { decision: 'no' }, 'marcos');
    m.emitir('reapertura', { reaperturas: 1, motivos: ['muy_caro'] }, 'marcos');
    const e = m.estado();
    expect(e.plan).toBeNull();
    expect(e.votos).toEqual({});
    expect(e.reaperturas).toBe(1);
    const h = await pintar(q, e);
    expect(h).not.toContain('sf-billete');
    expect(h).not.toContain('Falta su voto');

    const s = new Map<string, string>();
    const storage = { getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => void s.set(k, v), removeItem: (k: string) => void s.delete(k) } as Storage;
    guardarEnlaces(storage, 'q1', [{ agente_id: 'lucia', nombre: 'Lucía', url: `http://x/aprobar/q1#t=${TOKEN}` }]);
    const releer = vi.fn(async () => {});
    const reapertura = m.efectos.find((x) => x.tipo === 'reapertura')!;
    // Un evento de una versión anterior (lo que reenvía el SSE al recargar) no borra nada.
    alEventoAprobacion({ ...reapertura, version_plan: 0 }, { id: 'q1', version: 1, storage, borrar: borrarEnlaces, releer });
    expect(leerEnlaces(storage, 'q1')).not.toBeNull();
    expect(releer).not.toHaveBeenCalled();
    alEventoAprobacion(reapertura, { id: 'q1', version: 1, storage, borrar: borrarEnlaces, releer });
    expect(storage.getItem(claveEnlaces('q1'))).toBeNull();
    expect(releer).toHaveBeenCalledOnce();
  });

  it('(e) un `cierre` aprobada muestra «Copiar para WhatsApp» y «Añadir al calendario», y cierra el flujo', async () => {
    const q = quedada();
    const m = mesa(q);
    m.emitir('voto', { decision: 'si' }, 'lucia');
    m.emitir('voto', { decision: 'si' }, 'marcos');
    m.emitir('cierre', { estado: 'aprobada', motivo: 'acuerdo' });
    expect(m.es.readyState).toBe(2);
    const h = await pintar(q, m.estado());
    expect(h).toContain('Copiar para WhatsApp');
    expect(h).toMatch(/<a[^>]*href="\/api\/quedadas\/q1\/plan.ics"/);
    expect(h).toContain('Añadir al calendario');
    expect(h).toContain('Han aprobado Lucía y Marcos');
    expect(h).not.toContain('Generar enlaces');
    expect(h).not.toMatch(/<button[^>]*>(?:(?!<\/button>)[\s\S])*Me vale/);

    const s = new Map<string, string>([[claveEnlaces('q1'), '[]']]);
    const storage = { getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => void s.set(k, v), removeItem: (k: string) => void s.delete(k) } as Storage;
    alEventoAprobacion(m.efectos.at(-1)!, { id: 'q1', version: 1, storage, borrar: borrarEnlaces, releer: async () => {} });
    expect(s.size).toBe(0);
  });

  it('(f) ningún evento SSE ni el estado contienen #t= ni el token de los enlaces', async () => {
    const q = quedada();
    const m = mesa(q);
    const s = new Map<string, string>();
    const storage = { getItem: (k: string) => s.get(k) ?? null, setItem: (k: string, v: string) => void s.set(k, v), removeItem: (k: string) => void s.delete(k) } as Storage;
    guardarEnlaces(storage, 'q1', [{ agente_id: 'lucia', nombre: 'Lucía', url: `http://x/aprobar/q1#t=${TOKEN}` }]);
    m.emitir('voto', { decision: 'no' }, 'lucia');
    m.emitir('reapertura', { reaperturas: 1, motivos: ['otro'] }, 'lucia');
    for (const d of m.es.enviados) {
      expect(d).not.toContain('#t=');
      expect(d).not.toContain(TOKEN);
    }
    const estado = JSON.stringify(m.estado());
    expect(estado).not.toContain('#t=');
    expect(estado).not.toContain(TOKEN);
    const h = await pintar(q, m.estado());
    expect(h).not.toContain(TOKEN);
  });
});

describe('MesaIsla sigue siendo la única isla de la mesa', () => {
  it('pide las composiciones de la aprobación con import() directo, sin barrel', () => {
    const src = read('src/app/mesa/MesaIsla.tsx');
    for (const m of ['EstadoAprobacion', 'EnlacesAprobacion', 'BotonesAccion']) expect(src).toMatch(new RegExp(`import\\(['"]\\.\\./\\.\\./ui/${m}['"]\\)`));
    expect(src).not.toMatch(/from\s+['"]\.\.\/\.\.\/ui\/(EstadoAprobacion|EnlacesAprobacion|BotonesAccion)['"]/);
    expect(src).not.toMatch(/sessionStorage\.setItem|localStorage/);
  });

  it('mesa.css solo usa tokens', () => {
    const css = read('src/app/mesa/mesa.css').replace(/\/\*[\s\S]*?\*\//g, '');
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b/i);
    expect(css).not.toMatch(/\d+px/);
  });
});
