import { describe, expect, it, vi } from 'vitest';
import { crearQuedada, leerQuedada, listarAgentes, proximosFines, quedadaRapida } from './api.js';
import { abrirMesa, type EstadoConexion, type EventoMesa } from './sse.js';

/** EventSource falso: guarda las instancias para que el test emita eventos y errores a mano. */
class FalsoES {
  static instancias: FalsoES[] = [];
  readyState = 0;
  oyentes = new Map<string, ((e: { data: string; lastEventId: string }) => void)[]>();
  constructor(public url: string) {
    FalsoES.instancias.push(this);
  }
  addEventListener(tipo: string, fn: (e: { data: string; lastEventId: string }) => void) {
    this.oyentes.set(tipo, [...(this.oyentes.get(tipo) ?? []), fn]);
  }
  close() {
    this.readyState = 2;
  }
  abrir() {
    this.readyState = 1;
    for (const fn of this.oyentes.get('open') ?? []) fn({ data: '', lastEventId: '' });
  }
  emitir(seq: number, tipo = 'agente', ronda = 1) {
    const data = JSON.stringify({ seq, tipo, ronda, version_plan: 0, agente_id: 'lucia', payload: { n: seq }, creado_el: 'x' });
    for (const fn of this.oyentes.get(tipo) ?? []) fn({ data, lastEventId: String(seq) });
  }
  fallar() {
    this.readyState = 2;
    for (const fn of this.oyentes.get('error') ?? []) fn({ data: '', lastEventId: '' });
  }
}

/** document falso con visibilityState y su evento. */
function falsoDoc() {
  const fns: (() => void)[] = [];
  return {
    visibilityState: 'visible' as DocumentVisibilityState,
    addEventListener: (_: 'visibilitychange', fn: () => void) => fns.push(fn),
    removeEventListener: (_: 'visibilitychange', fn: () => void) => fns.splice(fns.indexOf(fn), 1),
    cambiar(v: DocumentVisibilityState) {
      this.visibilityState = v;
      for (const fn of [...fns]) fn();
    },
    oyentes: fns,
  };
}

/** window falso con los eventos online/offline del navegador. */
function falsaRed() {
  const fns = new Map<string, (() => void)[]>();
  return {
    addEventListener: (t: 'online' | 'offline', fn: () => void) => fns.set(t, [...(fns.get(t) ?? []), fn]),
    removeEventListener: (t: 'online' | 'offline', fn: () => void) => fns.set(t, (fns.get(t) ?? []).filter((f) => f !== fn)),
    emitir(t: 'online' | 'offline') {
      for (const fn of [...(fns.get(t) ?? [])]) fn();
    },
    cuenta: () => [...fns.values()].reduce((n, xs) => n + xs.length, 0),
  };
}

function montar() {
  FalsoES.instancias = [];
  const doc = falsoDoc();
  const red = falsaRed();
  const eventos: EventoMesa[] = [];
  const estados: EstadoConexion[] = [];
  const programados: (() => void)[] = [];
  const mesa = abrirMesa('q1', {
    onEvento: (e) => eventos.push(e),
    onEstado: (s) => estados.push(s),
    EventSource: FalsoES,
    doc,
    red,
    programar: (fn) => programados.push(fn),
  });
  const actual = () => FalsoES.instancias.at(-1)!;
  const reintentar = () => programados.splice(0).forEach((fn) => fn());
  return { mesa, doc, red, eventos, estados, actual, reintentar, programados };
}

describe('abrirMesa', () => {
  it('sin red (offline) corta y avisa «reconectando»; al volver (online) reabre ya con ?desde=, sin duplicados', () => {
    // Una conexión SSE abierta no siempre da `error` al perder la red (Chromium la deja colgada): el aviso
    // del navegador manda.
    const { actual, red, eventos, estados, reintentar } = montar();
    actual().abrir();
    actual().emitir(1);
    actual().emitir(2);
    const antes = actual();
    red.emitir('offline');
    expect(antes.readyState).toBe(2);
    expect(estados.at(-1)).toBe('reconectando');
    red.emitir('online');
    expect(FalsoES.instancias).toHaveLength(2);
    expect(actual().url).toBe('/api/quedadas/q1/eventos?desde=2');
    // El reintento que dejó programado el offline ya sobra: no abre otra conexión.
    reintentar();
    expect(FalsoES.instancias).toHaveLength(2);
    actual().abrir();
    actual().emitir(2);
    actual().emitir(3);
    expect(eventos.map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(estados.at(-1)).toBe('conectado');
  });

  it('online con la conexión viva no reabre, y tras cierre deja de escuchar la red', () => {
    const { actual, red, mesa } = montar();
    actual().abrir();
    red.emitir('online');
    expect(FalsoES.instancias).toHaveLength(1);
    mesa.cerrar();
    expect(red.cuenta()).toBe(0);
    red.emitir('online');
    expect(FalsoES.instancias).toHaveLength(1);
  });

  it('abre el flujo de la quedada y entrega los eventos en orden', () => {
    const { actual, eventos, estados } = montar();
    expect(actual().url).toBe('/api/quedadas/q1/eventos');
    actual().abrir();
    actual().emitir(1, 'moderador');
    actual().emitir(2, 'agente');
    actual().emitir(3, 'descartado');
    expect(eventos.map((e) => [e.seq, e.tipo])).toEqual([
      [1, 'moderador'],
      [2, 'agente'],
      [3, 'descartado'],
    ]);
    expect(estados).toEqual(['conectado']);
  });

  it('escucha todos los tipos de evento de la quedada', () => {
    const { actual } = montar();
    for (const t of ['moderador', 'agente', 'plan_final', 'voto', 'reapertura', 'cierre', 'descartado'])
      expect(actual().oyentes.has(t), t).toBe(true);
  });

  it('descarta un seq repetido o anterior', () => {
    const { actual, eventos, mesa } = montar();
    actual().emitir(1);
    actual().emitir(2);
    actual().emitir(2);
    actual().emitir(1);
    actual().emitir(3);
    expect(eventos.map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(mesa.ultimo()).toBe(3);
  });

  it('tras error cierra, avisa y reabre con ?desde=<ultimo>, sin duplicados ni huecos', () => {
    const { actual, eventos, estados, reintentar } = montar();
    const primera = actual();
    primera.abrir();
    primera.emitir(1);
    primera.emitir(2);
    primera.fallar();
    expect(estados.at(-1)).toBe('reconectando');
    expect(FalsoES.instancias).toHaveLength(1);
    reintentar();
    const segunda = actual();
    expect(segunda).not.toBe(primera);
    expect(segunda.url).toBe('/api/quedadas/q1/eventos?desde=2');
    segunda.abrir();
    // El servidor reenvía desde 3, pero si por carrera repite el 2, se descarta.
    segunda.emitir(2);
    segunda.emitir(3);
    segunda.emitir(4);
    const seqs = eventos.map((e) => e.seq);
    expect(seqs).toEqual([1, 2, 3, 4]);
    expect(estados.at(-1)).toBe('conectado');
    // La conexión vieja ya no entrega nada.
    primera.emitir(5);
    expect(eventos.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
  });

  it('visibilitychange a visible reabre solo si la conexión estaba cerrada', () => {
    const { actual, doc, programados } = montar();
    actual().abrir();
    actual().emitir(1);
    doc.cambiar('hidden');
    doc.cambiar('visible');
    expect(FalsoES.instancias).toHaveLength(1);
    // Cerrada por el navegador (p. ej. al suspender la pestaña) sin que llegue error.
    actual().readyState = 2;
    doc.cambiar('hidden');
    expect(FalsoES.instancias).toHaveLength(1);
    doc.cambiar('visible');
    expect(FalsoES.instancias).toHaveLength(2);
    expect(actual().url).toBe('/api/quedadas/q1/eventos?desde=1');
    expect(programados).toHaveLength(0);
  });

  it('visible con un reintento pendiente reabre ya, sin abrir dos conexiones', () => {
    const { actual, doc, reintentar } = montar();
    actual().emitir(1);
    actual().fallar();
    doc.cambiar('visible');
    expect(FalsoES.instancias).toHaveLength(2);
    reintentar();
    expect(FalsoES.instancias).toHaveLength(2);
  });

  it('un cierre «esperando_aprobaciones» no corta el flujo: los votos siguen llegando; el cierre final sí', () => {
    const { actual, eventos, estados } = montar();
    const enviar = (seq: number, tipo: string, payload: unknown) => {
      const data = JSON.stringify({ seq, tipo, ronda: 0, version_plan: 1, agente_id: null, payload, creado_el: 'x' });
      for (const fn of actual().oyentes.get(tipo) ?? []) fn({ data, lastEventId: String(seq) });
    };
    actual().abrir();
    enviar(1, 'cierre', { estado: 'esperando_aprobaciones', motivo: 'acuerdo' });
    expect(actual().readyState).toBe(1);
    enviar(2, 'voto', { decision: 'si' });
    enviar(3, 'cierre', { estado: 'aprobada', motivo: 'acuerdo' });
    expect(eventos.map((e) => e.tipo)).toEqual(['cierre', 'voto', 'cierre']);
    expect(actual().readyState).toBe(2);
    expect(estados.at(-1)).toBe('cerrado');
  });

  it('tras cierre no reabre: ni por error ni por visibilidad', () => {
    const { actual, doc, estados, reintentar, eventos } = montar();
    actual().abrir();
    actual().emitir(1);
    actual().emitir(2, 'cierre');
    expect(eventos.at(-1)?.tipo).toBe('cierre');
    expect(actual().readyState).toBe(2);
    actual().fallar();
    reintentar();
    doc.cambiar('visible');
    expect(FalsoES.instancias).toHaveLength(1);
    expect(estados.at(-1)).toBe('cerrado');
    expect(doc.oyentes).toHaveLength(0);
  });

  it('cerrar() corta la conexión y quita el oyente de visibilidad', () => {
    const { actual, doc, mesa, reintentar } = montar();
    actual().fallar();
    mesa.cerrar();
    reintentar();
    doc.cambiar('visible');
    expect(FalsoES.instancias).toHaveLength(1);
    expect(doc.oyentes).toHaveLength(0);
  });

  it('desde inicial: arranca después de lo ya leído por GET', () => {
    FalsoES.instancias = [];
    abrirMesa('q 2', { onEvento: () => {}, EventSource: FalsoES, doc: falsoDoc(), desde: 7 });
    expect(FalsoES.instancias[0]!.url).toBe('/api/quedadas/q%202/eventos?desde=7');
  });
});

describe('api', () => {
  const respuesta = (status: number, body: unknown) =>
    new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

  it('crearQuedada: POST con agentes y sábado; 201 → id', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => respuesta(201, { id: 'abc' }));
    expect(await crearQuedada(['lucia', 'marcos'], '2026-01-03', f)).toEqual({ ok: true, id: 'abc' });
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('/api/quedadas');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ agentes: ['lucia', 'marcos'], sabado: '2026-01-03' });
  });

  it('crearQuedada: 422 → {campo, motivo}[]', async () => {
    const errores = [{ campo: 'agentes', motivo: 'elige 2 o 3 agentes' }];
    expect(await crearQuedada(['lucia'], '2026-01-03', async () => respuesta(422, errores))).toEqual({ ok: false, errores });
  });

  it('crearQuedada: 500 o red caída lanzan', async () => {
    await expect(crearQuedada(['a', 'b'], 'x', async () => respuesta(500, {}))).rejects.toThrow();
    await expect(
      crearQuedada(['a', 'b'], 'x', async () => {
        throw new TypeError('offline');
      }),
    ).rejects.toThrow();
  });

  it('quedadaRapida: POST /api/quedadas/rapida', async () => {
    const f = vi.fn(async (_url: string, _init?: RequestInit) => respuesta(201, { id: 'r1' }));
    expect(await quedadaRapida(f)).toEqual({ ok: true, id: 'r1' });
    expect(f.mock.calls[0]![0]).toBe('/api/quedadas/rapida');
    expect(f.mock.calls[0]![1]?.method).toBe('POST');
  });

  it('leerQuedada: 404 → null', async () => {
    expect(await leerQuedada('nope', async () => respuesta(404, { error: 'not_found' }))).toBeNull();
    const q = { id: 'q1', estado: 'negociando', max_rondas: 6, participantes: [] };
    expect(await leerQuedada('q1', async () => respuesta(200, q))).toMatchObject(q);
  });

  it('listarAgentes y proximosFines devuelven las listas', async () => {
    const agentes = [{ id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '#A86F00', tono: 'entusiasta', origen: 'ejemplo' }];
    expect(await listarAgentes(async () => respuesta(200, { agentes }))).toEqual(agentes);
    expect(await proximosFines(async () => respuesta(200, { fines: ['2026-01-03'] }))).toEqual(['2026-01-03']);
    await expect(listarAgentes(async () => respuesta(500, {}))).rejects.toThrow();
  });
});
