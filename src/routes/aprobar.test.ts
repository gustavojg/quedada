import { describe, expect, it, vi } from 'vitest';
import { cargarCatalogo } from '../contenido/cargar.js';
import { VIGENCIA_TOKEN_MS } from '../quedadas/aprobacion.js';
import { crearQuedada, leerQuedada, listarParticipantes } from '../quedadas/repo.js';
import { testApp } from '../testing.js';
import { esperarNegociacion, lanzarNegociacion } from './quedadas.js';

vi.setConfig({ testTimeout: 20_000 });

const AHORA = new Date('2026-01-01T10:00:00Z');
const CATALOGO = cargarCatalogo();
type Enlace = { agente_id: string; nombre: string; url: string };
type Plan = { plan_id: string; coste_pp: number; dia: string; hora_inicio: string };

let n = 0;
async function preparar(participantes = ['lucia', 'marcos', 'dani']) {
  let reloj = AHORA;
  const t = testApp({ now: () => reloj });
  const id = `apr${++n}`;
  crearQuedada(t.deps.db, { id, sabado: '2026-01-03', semilla: 42, maxRondas: 6, rapida: true, now: AHORA, participantes });
  await lanzarNegociacion(t.deps, (req) => t.app.fetch(req), CATALOGO, id);
  expect(leerQuedada(t.deps.db, id)!.estado).toBe('esperando_aprobaciones');
  const res = await t.app.request(`/api/quedadas/${id}/enlaces`, { method: 'POST' });
  expect(res.status).toBe(200);
  const { enlaces } = (await res.json()) as { enlaces: Enlace[] };
  const token = (agente: string) => new URL(enlaces.find((e) => e.agente_id === agente)!.url).hash.slice('#t='.length);
  const auth = (tk: string) => ({ Authorization: `Bearer ${tk}` });
  const ver = (tk: string | null) => t.app.request(`/api/aprobar/${id}`, tk === null ? {} : { headers: auth(tk) });
  const votar = (tk: string | null, body: unknown) =>
    t.app.request(`/api/aprobar/${id}/voto`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(tk === null ? {} : auth(tk)) },
      body: JSON.stringify(body),
    });
  return { t, id, enlaces, token, ver, votar, q: () => leerQuedada(t.deps.db, id)!, avanzar: (ms: number) => (reloj = new Date(AHORA.getTime() + ms)) };
}

async function esNoValido(res: Response) {
  expect(res.status).toBe(401);
  const cuerpo = await res.text();
  expect(JSON.parse(cuerpo)).toEqual({ error: 'Enlace no válido' });
}

describe('GET /api/aprobar/:id', () => {
  it('con token válido: plan vigente, estado, reaperturas, participante del token y si ya votó', async () => {
    const { ver, token, q } = await preparar();
    const res = await ver(token('marcos'));
    expect(res.status).toBe(200);
    const cuerpo = (await res.json()) as Record<string, unknown>;
    expect(cuerpo).toMatchObject({
      estado: 'esperando_aprobaciones',
      reaperturas: 0,
      version_plan: 1,
      plan: q().plan_final as object,
      participante: { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos' },
      ya_voto: false,
      puede_rechazar: true,
    });
    const texto = JSON.stringify(cuerpo);
    for (const prohibido of ['token', 'preferencias', 'lineas_rojas', 'temporales']) expect(texto).not.toContain(prohibido);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('sin Authorization, token manipulado, caducado a 7 días y de otra quedada: 401 sin datos del plan', async () => {
    const a = await preparar();
    const b = await preparar(['lucia', 'marcos']);
    const tk = a.token('lucia');
    await esNoValido(await a.ver(null));
    await esNoValido(await a.t.app.request(`/api/aprobar/${a.id}`, { headers: { Authorization: tk } }));
    await esNoValido(await a.ver(tk.slice(0, -2) + (tk.endsWith('AA') ? 'BB' : 'AA')));
    await esNoValido(await a.ver(b.token('lucia')));
    await esNoValido(await a.t.app.request(`/api/aprobar/no-existe`, { headers: { Authorization: `Bearer ${tk}` } }));
    a.avanzar(VIGENCIA_TOKEN_MS);
    await esNoValido(await a.ver(tk));
    await esNoValido(await a.votar(tk, { decision: 'si' }));
  });

  it('si la quedada está negociando devuelve plan: null', async () => {
    const { t, id, ver, token } = await preparar();
    t.deps.db.prepare("UPDATE quedada SET estado = 'negociando' WHERE id = ?").run(id);
    const cuerpo = (await (await ver(token('lucia'))).json()) as { plan: unknown; estado: string };
    expect(cuerpo).toMatchObject({ plan: null, estado: 'negociando' });
  });
});

describe('POST /api/aprobar/:id/voto', () => {
  it('voto válido por enlace da 200; el segundo da 409; ya_voto pasa a true', async () => {
    const { t, id, votar, ver, token } = await preparar();
    const res = await votar(token('lucia'), { decision: 'si' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ estado: 'esperando_aprobaciones', reabre: false });
    expect(t.deps.db.prepare('SELECT agente_id, via FROM voto WHERE quedada_id = ?').all(id)).toEqual([{ agente_id: 'lucia', via: 'enlace' }]);
    expect(((await (await ver(token('lucia'))).json()) as { ya_voto: boolean }).ya_voto).toBe(true);
    expect((await votar(token('lucia'), { decision: 'si' })).status).toBe(409);
  });

  it('cuerpo no válido da 422 {campo, motivo}[]: «no» sin motivo, decisión rara, comentario largo', async () => {
    const { votar, token } = await preparar();
    const casos = [
      [{ decision: 'no' }, 'motivos'],
      [{ decision: 'no', motivos: [] }, 'motivos'],
      [{ decision: 'quizas' }, 'decision'],
      [{ decision: 'si', comentario: 'x'.repeat(141) }, 'comentario'],
      [{ decision: 'no', motivos: ['carisimo'] }, 'motivos'],
    ] as const;
    for (const [body, campo] of casos) {
      const res = await votar(token('lucia'), body);
      expect(res.status, JSON.stringify(body)).toBe(422);
      expect(await res.json()).toContainEqual({ campo, motivo: expect.any(String) });
    }
  });

  it('«no» con muy_caro reabre y, tras esperarNegociacion, hay plan nuevo con versión +1', async () => {
    const { t, id, votar, token, q } = await preparar();
    const antes = q().plan_final as Plan;
    const res = await votar(token('marcos'), { decision: 'no', motivos: ['muy_caro'], comentario: 'privado' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ estado: 'negociando', reabre: true });
    await esperarNegociacion(t.deps, id);
    expect(q()).toMatchObject({ estado: 'esperando_aprobaciones', version_plan: 2, reaperturas: 1 });
    const despues = q().plan_final as Plan;
    expect(despues.coste_pp).toBeLessThanOrEqual(Math.max(0, antes.coste_pp - 1));
    expect(listarParticipantes(t.deps.db, id).find((p) => p.agente_id === 'marcos')!.temporales[0]).toMatchObject({ tipo: 'excluir_opcion' });
    // El mismo enlace sigue valiendo para la versión nueva.
    expect((await votar(token('marcos'), { decision: 'si' })).status).toBe(200);
  });

  it('tras 2 reaperturas, el «no» da 409', async () => {
    const { t, id, votar, token, q } = await preparar();
    for (let i = 0; i < 2; i++) {
      expect((await votar(token('dani'), { decision: 'no', motivos: ['otro'] })).status).toBe(200);
      await esperarNegociacion(t.deps, id);
      expect(q().estado).toBe('esperando_aprobaciones');
    }
    const res = await votar(token('lucia'), { decision: 'no', motivos: ['lejos'] });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ error: expect.any(String) });
    expect(((await (await t.app.request(`/api/aprobar/${id}`, { headers: { Authorization: `Bearer ${token('lucia')}` } })).json()) as { puede_rechazar: boolean }).puede_rechazar).toBe(false);
  });

  it('todos «sí» dan aprobada y el token deja de valer (401)', async () => {
    const { votar, ver, token, q } = await preparar();
    for (const a of ['lucia', 'marcos']) expect((await votar(token(a), { decision: 'si' })).status).toBe(200);
    const res = await votar(token('dani'), { decision: 'si' });
    expect(await res.json()).toEqual({ estado: 'aprobada', reabre: false });
    expect(q().estado).toBe('aprobada');
    await esNoValido(await ver(token('lucia')));
  });
});
