import { Hono } from 'hono';
import { describe, expect, it, vi } from 'vitest';
import { cargarCatalogo } from './contenido/cargar.js';
import { crearLogger } from './log.js';
import { crearQuedada, eventosDesde, leerQuedada, type Evento } from './quedadas/repo.js';
import { busDe, esperarNegociacion, lanzarNegociacion } from './routes/quedadas.js';
import { testApp } from './testing.js';

function appConLog() {
  const lineas: string[] = [];
  const log = crearLogger((l) => lineas.push(l));
  const app = new Hono();
  app.use('*', log.middleware);
  app.get('/api/quedadas/:id', (c) => c.json({ ok: true }));
  app.post('/api/aprobar/:id/voto', async (c) => c.json({ visto: (await c.req.json()) as unknown }));
  return { app, log, lineas };
}

describe('log: una línea JSON por petición', () => {
  it('registra el patrón de ruta, el estado y ms; nunca cabeceras, tokens, ids ni query', async () => {
    const { app, lineas } = appConLog();
    const res = await app.request('/api/quedadas/abc?desde=7', { headers: { Authorization: 'Bearer secreto123' } });
    expect(res.status).toBe(200);
    expect(lineas).toHaveLength(1);
    const linea = lineas[0]!;
    const datos = JSON.parse(linea) as Record<string, unknown>;
    expect(datos).toMatchObject({ metodo: 'GET', ruta: '/api/quedadas/:id', estado: 200 });
    expect(typeof datos.ms).toBe('number');
    expect(typeof datos.t).toBe('string');
    expect(linea).not.toContain('secreto123');
    expect(linea.toLowerCase()).not.toContain('authorization');
    expect(linea).not.toContain('abc');
    expect(linea).not.toContain('desde');
  });

  it('no registra el cuerpo de /api/aprobar', async () => {
    const { app, lineas } = appConLog();
    await app.request('/api/aprobar/q1/voto', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ decision: 'no', comentario: 'comentario-privado' }),
    });
    expect(lineas).toHaveLength(1);
    expect(lineas[0]).not.toContain('comentario-privado');
    expect(JSON.parse(lineas[0]!)).toMatchObject({ metodo: 'POST', ruta: '/api/aprobar/:id/voto', estado: 200 });
  });

  it('warn sale por el mismo escritor con nivel warn', () => {
    const { log, lineas } = appConLog();
    log.warn('aviso de prueba');
    expect(lineas).toHaveLength(1);
    expect(JSON.parse(lineas[0]!)).toMatchObject({ nivel: 'warn', msg: 'aviso de prueba' });
  });

  it('info sale por el mismo escritor', () => {
    const { log, lineas } = appConLog();
    log.info('hola');
    expect(JSON.parse(lineas[0]!)).toMatchObject({ nivel: 'info', msg: 'hola' });
  });
});

describe('log montado en createApp', () => {
  it('testApp captura las líneas en `lineas`, también en los 404 de /api', async () => {
    const { app, lineas } = testApp();
    await app.request('/health');
    await app.request('/api/nada/xyz123');
    const datos = lineas.map((l) => JSON.parse(l) as { ruta: string; estado: number });
    expect(datos).toContainEqual(expect.objectContaining({ ruta: '/health', estado: 200 }));
    expect(datos).toContainEqual(expect.objectContaining({ ruta: '/api/*', estado: 404 }));
    expect(lineas.join('\n')).not.toContain('xyz123');
  });

  it('testApp admite los valores del moderador con override', () => {
    expect(testApp().deps.config).toMatchObject({ maxRondas: 6, turnoPausaMs: 0, turnoTimeoutMs: 5000, mesaAprueba: true });
    expect(testApp({ config: { maxRondas: 3 } }).deps.config.maxRondas).toBe(3);
  });
});

describe('ningún token de aprobación en logs, eventos ni SSE', () => {
  vi.setConfig({ testTimeout: 30_000 });

  it('enlaces, votos por enlace y por mesa, reapertura y cierre: ni token ni Authorization ni cuerpos', async () => {
    const t = testApp();
    const id = 'q-log';
    crearQuedada(t.deps.db, { id, sabado: '2026-01-03', semilla: 42, maxRondas: 6, rapida: true, now: t.deps.now(), participantes: ['lucia', 'marcos', 'dani'] });
    const vivos: Evento[] = [];
    busDe(t.deps).suscribir(id, (e) => vivos.push(e));
    await lanzarNegociacion(t.deps, (req) => t.app.fetch(req), cargarCatalogo(), id);

    type Enlace = { agente_id: string; url: string };
    const tokens: string[] = [];
    const pedirEnlaces = async () => {
      const { enlaces } = (await (await t.app.request(`/api/quedadas/${id}/enlaces`, { method: 'POST' })).json()) as { enlaces: Enlace[] };
      const deAgente = Object.fromEntries(enlaces.map((e) => [e.agente_id, new URL(e.url).hash.slice(3)]));
      tokens.push(...Object.values(deAgente));
      return deAgente;
    };
    const COMENTARIO = 'comentario-que-no-sale-del-voto';
    const porEnlace = (token: string, body: unknown) =>
      t.app.request(`/api/aprobar/${id}/voto`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(body),
      });
    const porMesa = (body: unknown) =>
      t.app.request(`/api/quedadas/${id}/votos`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

    await pedirEnlaces();
    const tk = await pedirEnlaces();
    expect((await t.app.request(`/api/aprobar/${id}`, { headers: { Authorization: `Bearer ${tk.lucia}` } })).status).toBe(200);
    expect((await porEnlace(tk.lucia!, { decision: 'si', comentario: COMENTARIO })).status).toBe(200);
    expect((await porEnlace(tk.marcos!, { decision: 'no', motivos: ['muy_caro'], comentario: COMENTARIO })).status).toBe(200);
    await esperarNegociacion(t.deps, id);
    expect(leerQuedada(t.deps.db, id)!.estado).toBe('esperando_aprobaciones');
    // Un token viejo (de la primera tanda) y uno inventado también dan 401 sin dejar rastro.
    expect((await porEnlace(tokens[0]!, { decision: 'si' })).status).toBe(401);
    expect((await porEnlace('inventado-' + 'x'.repeat(40), { decision: 'si' })).status).toBe(401);
    expect((await porEnlace(tk.dani!, { decision: 'si' })).status).toBe(200);
    expect((await porMesa({ agente_id: 'lucia', decision: 'si', comentario: COMENTARIO })).status).toBe(200);
    expect((await porMesa({ agente_id: 'marcos', decision: 'si' })).status).toBe(200);
    expect(leerQuedada(t.deps.db, id)!.estado).toBe('aprobada');

    // SSE: el log completo, de la BD, hasta el último seq.
    const ultimo = eventosDesde(t.deps.db, id, 0).at(-1)!.seq;
    const res = await t.app.request(`/api/quedadas/${id}/eventos`);
    const lector = res.body!.getReader();
    const dec = new TextDecoder();
    let sse = '';
    while (!sse.includes(`id: ${ultimo}\n`)) {
      const { value, done } = await lector.read();
      if (done) break;
      sse += dec.decode(value, { stream: true });
    }
    await lector.cancel();
    expect(sse).toContain('event: reapertura');

    const payloads = (t.deps.db.prepare('SELECT payload_json FROM evento WHERE quedada_id = ?').all(id) as { payload_json: string }[]).map((f) => f.payload_json);
    const textos = { lineas: t.lineas.join('\n'), payloads: payloads.join('\n'), sse, vivos: JSON.stringify(vivos) };
    expect(tokens).toHaveLength(6);
    // El detector no es trivial: los tokens son base64url de 32 bytes.
    expect(tokens.every((x) => /^[A-Za-z0-9_-]{43}$/.test(x))).toBe(true);
    for (const [donde, texto] of Object.entries(textos)) {
      for (const token of tokens) expect(texto, donde).not.toContain(token);
      expect(texto.toLowerCase(), donde).not.toContain('authorization');
      expect(texto.toLowerCase(), donde).not.toContain('bearer');
      expect(texto, donde).not.toContain(COMENTARIO);
      expect(texto, donde).not.toContain('#t=');
    }

    // /api/aprobar/* solo deja {t, metodo, ruta, estado, ms}: patrón de ruta y nada del cuerpo.
    const deAprobar = t.lineas.map((l) => JSON.parse(l) as Record<string, unknown>).filter((l) => String(l.ruta).startsWith('/api/aprobar'));
    expect(deAprobar.length).toBeGreaterThanOrEqual(6);
    for (const l of deAprobar) {
      expect(Object.keys(l).sort()).toEqual(['estado', 'metodo', 'ms', 'ruta', 't']);
      expect(['/api/aprobar/:id', '/api/aprobar/:id/voto']).toContain(l.ruta);
    }
    expect(t.lineas.join('\n')).not.toContain(id);
  });
});
