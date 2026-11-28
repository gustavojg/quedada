import type { AddressInfo } from 'node:net';
import os from 'node:os';
import { serve, type ServerType } from '@hono/node-server';
import { Hono } from 'hono';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Deps } from '../app.js';
import { cargarPersonas } from '../contenido/cargar.js';
import { sembrarPersonas } from '../contenido/sembrar.js';
import { openDb } from '../db.js';
import { testApp } from '../testing.js';
import { crearClienteA2A, NoAutorizado } from './cliente.js';
import { a2aRoutes } from './servidor.js';
import { obtenerSecreto, tokenAgente } from './tokens.js';

/** Arranca en el puerto 0 y construye la app cuando ya se conoce la URL base. */
async function levantar(construir: (baseUrl: string) => Hono): Promise<{ server: ServerType; base: string }> {
  let app: Hono | undefined;
  const server = serve({ fetch: (req) => app!.fetch(req), port: 0, hostname: '127.0.0.1' });
  await new Promise<void>((ok) => (server.listening ? ok() : server.once('listening', () => ok())));
  const { port } = server.address() as AddressInfo;
  const base = `http://127.0.0.1:${port}`;
  app = construir(base);
  return { server, base };
}

const cerrar = (s: ServerType) => new Promise<void>((ok) => s.close(() => ok()));

describe('cliente A2A contra servidores reales (puerto 0)', () => {
  let principal: { server: ServerType; base: string };
  let externo: { server: ServerType; base: string };
  let tokenDe: (id: string) => string;
  let tokenTercero: string;

  beforeAll(async () => {
    principal = await levantar((base) => {
      const t = testApp({ config: { webDir: os.tmpdir(), baseUrl: base } });
      const secreto = obtenerSecreto(t.deps.db);
      tokenDe = (id) => tokenAgente(secreto, id, 1);
      return t.app;
    });
    externo = await levantar((base) => {
      const db = openDb(':memory:');
      const dani = cargarPersonas().find((p) => p.id === 'dani')!;
      sembrarPersonas(db, [{ ...dani, id: 'tercero', personalidad: { ...dani.personalidad, nombre: 'Tercero' } }], new Date());
      tokenTercero = tokenAgente(obtenerSecreto(db), 'tercero', 1);
      const deps: Deps = {
        db,
        mailer: { send: async () => {} },
        now: () => new Date('2026-01-01T10:00:00Z'),
        clientIp: () => '203.0.113.2',
        config: { webDir: os.tmpdir(), baseUrl: `${base}/ext` },
      };
      const app = new Hono();
      app.route('/ext/agents', a2aRoutes(deps));
      return app;
    });
  });

  afterAll(async () => {
    await cerrar(principal.server);
    await cerrar(externo.server);
  });

  it('resuelve las 3 cards por URL base, con y sin prefijo', async () => {
    const cliente = crearClienteA2A({ fetch: (req) => fetch(req) });
    const lucia = await cliente.resolverCard(principal.base, 'lucia');
    const marcos = await cliente.resolverCard(`${principal.base}/`, 'marcos');
    const tercero = await cliente.resolverCard(`${externo.base}/ext/`, 'tercero');
    expect(lucia.name).toBe('Lucía');
    expect(marcos.supportedInterfaces[0]!.url).toBe(`${principal.base}/agents/marcos/a2a`);
    expect(tercero.name).toBe('Tercero');
    expect(tercero.supportedInterfaces[0]!.url).toBe(`${externo.base}/ext/agents/tercero/a2a`);
  });

  it('con token válido responde; sin token o con token malo, NoAutorizado', async () => {
    const cliente = crearClienteA2A({ fetch: (req) => fetch(req) });
    const lucia = await cliente.resolverCard(principal.base, 'lucia');
    const tercero = await cliente.resolverCard(`${externo.base}/ext`, 'tercero');
    expect((await cliente.enviarTurno(lucia, tokenDe('lucia'), 'tu turno')).texto).toBeTypeOf('string');
    expect((await cliente.enviarTurno(tercero, tokenTercero, 'tu turno')).texto).toBeTypeOf('string');
    await expect(cliente.enviarTurno(lucia, '', 'tu turno')).rejects.toBeInstanceOf(NoAutorizado);
    await expect(cliente.enviarTurno(lucia, tokenDe('marcos'), 'tu turno')).rejects.toBeInstanceOf(NoAutorizado);
    await expect(cliente.enviarTurno(tercero, tokenDe('lucia'), 'tu turno')).rejects.toBeInstanceOf(NoAutorizado);
  });

  it('el token va solo en Authorization: nunca en la URL ni en el cuerpo', async () => {
    const vistas: { url: string; auth: string | null; cuerpo: string }[] = [];
    const cliente = crearClienteA2A({
      fetch: async (req) => {
        vistas.push({ url: req.url, auth: req.headers.get('authorization'), cuerpo: await req.clone().text() });
        return fetch(req);
      },
    });
    const token = tokenDe('marcos');
    const marcos = await cliente.resolverCard(principal.base, 'marcos');
    await cliente.enviarTurno(marcos, token, 'tu turno');
    expect(vistas).toHaveLength(2);
    for (const v of vistas) {
      expect(v.url).not.toContain(token);
      expect(v.cuerpo).not.toContain(token);
    }
    expect(vistas[0]!.auth).toBeNull();
    expect(vistas[1]!.auth).toBe(`Bearer ${token}`);
  });
});

describe('cliente A2A sin sockets (fetch = app.fetch)', () => {
  it('resuelve la card y conversa con lucia', async () => {
    const { app, deps } = testApp();
    const cliente = crearClienteA2A({ fetch: (req) => app.fetch(req) });
    const card = await cliente.resolverCard(deps.config.baseUrl, 'lucia');
    const r = await cliente.enviarTurno(card, tokenAgente(obtenerSecreto(deps.db), 'lucia', 1), 'hola');
    expect(r.texto.length).toBeGreaterThan(0);
    await expect(cliente.enviarTurno(card, 'malo', 'hola')).rejects.toBeInstanceOf(NoAutorizado);
  });

  it('card de un agente inexistente lanza un error', async () => {
    const { app, deps } = testApp();
    const cliente = crearClienteA2A({ fetch: (req) => app.fetch(req) });
    await expect(cliente.resolverCard(deps.config.baseUrl, 'nadie')).rejects.toThrow(/404/);
  });
});
