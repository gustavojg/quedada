import { describe, expect, it } from 'vitest';
import { testApp } from '../testing.js';
import { obtenerSecreto, tokenAgente } from './tokens.js';

const URL_A2A = 'http://127.0.0.1:3000/agents/lucia/a2a';

function preparar() {
  const t = testApp();
  const secreto = obtenerSecreto(t.deps.db);
  return { ...t, tokenDe: (id: string) => tokenAgente(secreto, id, 1) };
}

/** Petición v1.0 (`SendMessage`, cabecera A2A-Version: 1.0). */
const enviarV1 = (id: number | string = 7) =>
  JSON.stringify({
    jsonrpc: '2.0',
    id,
    method: 'SendMessage',
    params: { message: { messageId: 'm-1', role: 'ROLE_USER', parts: [{ text: 'tu turno' }] } },
  });

/** Petición v0.3 (`message/send`, sin cabecera A2A-Version). */
const enviarV03 = (id: number | string = 7) =>
  JSON.stringify({
    jsonrpc: '2.0',
    id,
    method: 'message/send',
    params: { message: { kind: 'message', messageId: 'm-1', role: 'user', parts: [{ kind: 'text', text: 'tu turno' }] } },
  });

function post(app: ReturnType<typeof testApp>['app'], body: string, headers: Record<string, string> = {}) {
  return app.request('/agents/lucia/a2a', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body,
  });
}

async function esErrorAuth(res: Response) {
  expect(res.status).toBe(401);
  expect(res.headers.get('www-authenticate')).toBe('Bearer');
  const json = (await res.json()) as any;
  expect(json.jsonrpc).toBe('2.0');
  expect(json.id).toBeNull();
  expect(typeof json.error.code).toBe('number');
  expect(typeof json.error.message).toBe('string');
}

describe('GET /agents/:id/.well-known/agent-card.json', () => {
  it('sirve la card de lucia', async () => {
    const { app } = preparar();
    const res = await app.request('/agents/lucia/.well-known/agent-card.json');
    expect(res.status).toBe(200);
    const card = (await res.json()) as any;
    expect(card.name).toBe('Lucía');
    expect(card.supportedInterfaces[0].url).toBe(URL_A2A);
  });

  it('404 JSON si el agente no existe', async () => {
    const { app } = preparar();
    const res = await app.request('/agents/nadie/.well-known/agent-card.json');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
  });
});

describe('POST /agents/:id/a2a', () => {
  it('401 sin Authorization', async () => {
    const { app } = preparar();
    await esErrorAuth(await post(app, enviarV1(), { 'a2a-version': '1.0' }));
  });

  it('401 con esquema distinto de Bearer', async () => {
    const { app, tokenDe } = preparar();
    await esErrorAuth(await post(app, enviarV1(), { authorization: `Basic ${tokenDe('lucia')}` }));
  });

  it('401 con el token de otro agente', async () => {
    const { app, tokenDe } = preparar();
    await esErrorAuth(await post(app, enviarV1(), { authorization: `Bearer ${tokenDe('marcos')}` }));
  });

  it('401 con token alterado', async () => {
    const { app, tokenDe } = preparar();
    const t = tokenDe('lucia');
    await esErrorAuth(await post(app, enviarV1(), { authorization: `Bearer ${t.slice(0, -2)}xx` }));
  });

  it('401 en un agente inexistente aunque el token cuadre', async () => {
    const { app, tokenDe } = preparar();
    const res = await app.request('/agents/nadie/a2a', {
      method: 'POST',
      headers: { authorization: `Bearer ${tokenDe('nadie')}` },
      body: enviarV1(),
    });
    await esErrorAuth(res);
  });

  it('token válido + SendMessage (v1.0) → 200 con result y el mismo id', async () => {
    const { app, tokenDe } = preparar();
    const res = await post(app, enviarV1('abc'), { authorization: `Bearer ${tokenDe('lucia')}`, 'a2a-version': '1.0' });
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json).toMatchObject({ jsonrpc: '2.0', id: 'abc' });
    expect(json.error).toBeUndefined();
    expect(json.result.message.role).toBe('ROLE_AGENT');
    expect(json.result.message.parts[0].text).toBeTypeOf('string');
  });

  it('token válido + message/send (v0.3) → 200 con result y el mismo id', async () => {
    const { app, tokenDe } = preparar();
    const res = await post(app, enviarV03(42), { authorization: `Bearer ${tokenDe('lucia')}` });
    expect(res.status).toBe(200);
    const json = (await res.json()) as any;
    expect(json).toMatchObject({ jsonrpc: '2.0', id: 42 });
    expect(json.error).toBeUndefined();
    expect(json.result.kind).toBe('message');
    expect(json.result.role).toBe('agent');
    expect(json.result.parts[0]).toMatchObject({ kind: 'text' });
  });

  it('método desconocido → -32601', async () => {
    const { app, tokenDe } = preparar();
    const body = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'Bailar', params: {} });
    const res = await post(app, body, { authorization: `Bearer ${tokenDe('lucia')}`, 'a2a-version': '1.0' });
    const json = (await res.json()) as any;
    expect(json.id).toBe(1);
    expect(json.error.code).toBe(-32601);
  });

  it('cuerpo no JSON → -32700', async () => {
    const { app, tokenDe } = preparar();
    const res = await post(app, '{ esto no', { authorization: `Bearer ${tokenDe('lucia')}` });
    const json = (await res.json()) as any;
    expect(json).toMatchObject({ jsonrpc: '2.0', id: null });
    expect(json.error.code).toBe(-32700);
  });

  it('cuerpo > 16 KB → 413', async () => {
    const { app, tokenDe } = preparar();
    const grande = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'SendMessage', params: { x: 'a'.repeat(17 * 1024) } });
    const res = await post(app, grande, { authorization: `Bearer ${tokenDe('lucia')}` });
    expect(res.status).toBe(413);
    const json = (await res.json()) as any;
    expect(json.jsonrpc).toBe('2.0');
    expect(typeof json.error.code).toBe('number');
  });

  it('las rutas /agents no caen en la web estática', async () => {
    const { app } = preparar();
    const res = await app.request('/agents/lucia/otra-cosa');
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toContain('application/json');
  });
});
