import { Hono } from 'hono';
import { describe, expect, it } from 'vitest';
import { crearLogger } from './log.js';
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
