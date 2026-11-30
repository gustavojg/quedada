import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cargarCatalogo } from '../contenido/cargar.js';
import { crearBus } from '../moderador/bus.js';
import { negociar } from '../moderador/negociacion.js';
import { testApp } from '../testing.js';
import { ErrorAprobacion, generarEnlaces, resolverToken, VIGENCIA_TOKEN_MS, votar, votosVigentes } from './aprobacion.js';
import { actualizarEstado, crearQuedada, eventosDesde, leerQuedada, listarParticipantes, leerTokens } from './repo.js';

const CATALOGO = cargarCatalogo();
const SEMILLA = 42;
const AHORA = new Date('2026-01-01T10:00:00Z');
const AGENTES = ['lucia', 'marcos', 'dani'];

let n = 0;
async function preparar() {
  const t = testApp();
  const bus = crearBus();
  const deps = { now: t.deps.now, config: t.deps.config, bus, catalogo: CATALOGO };
  const id = `q${++n}`;
  crearQuedada(t.deps.db, { id, sabado: '2026-01-03', semilla: SEMILLA, maxRondas: 6, rapida: true, now: AHORA, participantes: AGENTES });
  const renegociar = async (semilla = SEMILLA) => {
    const q = leerQuedada(t.deps.db, id)!;
    return negociar({
      db: t.deps.db,
      bus,
      fetch: (req) => t.app.fetch(req),
      config: t.deps.config,
      catalogo: CATALOGO,
      now: t.deps.now,
      log: t.deps.log!,
      quedadaId: id,
      semilla,
      version: q.version_plan,
    });
  };
  await renegociar();
  const db = t.deps.db;
  return { t, db, deps, id, renegociar, q: () => leerQuedada(db, id)! };
}

const tokenDe = (url: string) => new URL(url).hash.replace(/^#t=/, '');
const codigo = (f: () => unknown) => {
  try {
    f();
  } catch (e) {
    if (e instanceof ErrorAprobacion) return { status: e.status, errores: e.errores };
    throw e;
  }
  return null;
};

describe('publicar el plan (lo hace negociar)', () => {
  it('negociar deja esperando_aprobaciones y version_plan + 1', async () => {
    const { q } = await preparar();
    expect(q()).toMatchObject({ estado: 'esperando_aprobaciones', version_plan: 1 });
    expect(q().plan_final).not.toBeNull();
  });
});

describe('generarEnlaces', () => {
  it('un enlace único por participante con BASE_URL/aprobar/<id>#t=<token> de 32 bytes', async () => {
    const { db, deps, id } = await preparar();
    const enlaces = generarEnlaces(db, deps, id);
    expect(enlaces.map((e) => e.agente_id)).toEqual(AGENTES);
    expect(enlaces.map((e) => e.nombre)).toEqual(['Lucía', 'Marcos', 'Dani']);
    for (const e of enlaces) {
      expect(e.url.startsWith(`http://127.0.0.1:3000/aprobar/${id}#t=`)).toBe(true);
      expect(Buffer.from(tokenDe(e.url), 'base64url')).toHaveLength(32);
    }
    expect(new Set(enlaces.map((e) => tokenDe(e.url))).size).toBe(3);
  });

  it('en BD solo queda el hash SHA-256 hex con su fecha, y ni token ni URL aparecen en evento', async () => {
    const { db, deps, id } = await preparar();
    const enlaces = generarEnlaces(db, deps, id);
    const tokens = leerTokens(db, id);
    enlaces.forEach((e, i) => {
      const token = tokenDe(e.url);
      expect(tokens[i]!.token_hash).toBe(createHash('sha256').update(token).digest('hex'));
      expect(tokens[i]!.token_emitido_el).toBe(AHORA.toISOString());
    });
    const volcado = JSON.stringify(db.prepare('SELECT * FROM participante').all()) + JSON.stringify(db.prepare('SELECT * FROM evento').all());
    for (const e of enlaces) {
      expect(volcado).not.toContain(tokenDe(e.url));
      expect(volcado).not.toContain(e.url);
    }
  });

  it('regenerar invalida los anteriores', async () => {
    const { db, deps, id } = await preparar();
    const viejos = generarEnlaces(db, deps, id);
    const nuevos = generarEnlaces(db, deps, id);
    for (const [i, v] of viejos.entries()) {
      expect(resolverToken(db, id, tokenDe(v.url), AHORA)).toBeNull();
      expect(resolverToken(db, id, tokenDe(nuevos[i]!.url), AHORA)?.agente_id).toBe(v.agente_id);
    }
  });

  it('solo en negociando o esperando_aprobaciones (si no, 409); 404 si no existe', async () => {
    const { db, deps, id } = await preparar();
    actualizarEstado(db, id, { estado: 'negociando' });
    expect(generarEnlaces(db, deps, id)).toHaveLength(3);
    for (const estado of ['aprobada', 'sin_acuerdo', 'cancelada'] as const) {
      actualizarEstado(db, id, { estado });
      expect(codigo(() => generarEnlaces(db, deps, id))?.status).toBe(409);
    }
    expect(codigo(() => generarEnlaces(db, deps, 'no-existe'))?.status).toBe(404);
  });
});

describe('resolverToken', () => {
  it('válido, manipulado, ausente, caducado a los 7 días exactos y de otra quedada', async () => {
    const a = await preparar();
    const enlaces = generarEnlaces(a.db, a.deps, a.id);
    const token = tokenDe(enlaces[1]!.url);
    expect(resolverToken(a.db, a.id, token, AHORA)).toMatchObject({ agente_id: 'marcos' });
    const ultimo = token.at(-1) === 'A' ? 'B' : 'A';
    expect(resolverToken(a.db, a.id, token.slice(0, -1) + ultimo, AHORA)).toBeNull();
    expect(resolverToken(a.db, a.id, '', AHORA)).toBeNull();
    expect(resolverToken(a.db, a.id, null, AHORA)).toBeNull();
    expect(resolverToken(a.db, a.id, undefined, AHORA)).toBeNull();
    const casi = new Date(AHORA.getTime() + VIGENCIA_TOKEN_MS - 1);
    expect(VIGENCIA_TOKEN_MS).toBe(7 * 24 * 3600 * 1000);
    expect(resolverToken(a.db, a.id, token, casi)).not.toBeNull();
    expect(resolverToken(a.db, a.id, token, new Date(AHORA.getTime() + VIGENCIA_TOKEN_MS))).toBeNull();
    // Otra quedada en la misma BD.
    const otra = 'otra-q';
    crearQuedada(a.db, { id: otra, sabado: '2026-01-03', semilla: 1, maxRondas: 6, rapida: false, now: AHORA, participantes: AGENTES });
    expect(resolverToken(a.db, otra, token, AHORA)).toBeNull();
    expect(resolverToken(a.db, 'no-existe', token, AHORA)).toBeNull();
  });

  it('estado aprobada o sin_acuerdo lo invalida', async () => {
    const { db, deps, id } = await preparar();
    const token = tokenDe(generarEnlaces(db, deps, id)[0]!.url);
    actualizarEstado(db, id, { estado: 'negociando' });
    expect(resolverToken(db, id, token, AHORA)).not.toBeNull();
    for (const estado of ['aprobada', 'sin_acuerdo', 'cancelada'] as const) {
      actualizarEstado(db, id, { estado });
      expect(resolverToken(db, id, token, AHORA)).toBeNull();
    }
  });
});

describe('votar', () => {
  const si = (id: string, agenteId: string, via: 'enlace' | 'mesa' = 'mesa') =>
    ({ quedadaId: id, agenteId, decision: 'si', motivos: [], comentario: null, via }) as const;

  it('un «sí» registra el voto y emite un evento voto sin tokens ni comentario', async () => {
    const { db, deps, id } = await preparar();
    const token = tokenDe(generarEnlaces(db, deps, id)[0]!.url);
    const antes = eventosDesde(db, id, 0).length;
    const r = votar(db, deps, { ...si(id, 'lucia', 'enlace'), comentario: 'comentario-secreto' });
    expect(r).toEqual({ reabre: false, estado: 'esperando_aprobaciones' });
    const nuevos = eventosDesde(db, id, 0).slice(antes);
    expect(nuevos).toHaveLength(1);
    expect(nuevos[0]).toMatchObject({ tipo: 'voto', agente_id: 'lucia', version_plan: 1, payload: { decision: 'si' } });
    expect(JSON.stringify(nuevos)).not.toContain(token);
    expect(JSON.stringify(nuevos)).not.toContain('comentario-secreto');
    expect(db.prepare('SELECT comentario, via FROM voto').get()).toEqual({ comentario: 'comentario-secreto', via: 'enlace' });
    expect(votosVigentes(db, id)).toEqual([{ agente_id: 'lucia', decision: 'si' }]);
  });

  it('voto duplicado da 409', async () => {
    const { db, deps, id } = await preparar();
    votar(db, deps, si(id, 'lucia'));
    expect(codigo(() => votar(db, deps, si(id, 'lucia')))?.status).toBe(409);
  });

  it('fuera de esperando_aprobaciones da 409', async () => {
    const { db, deps, id } = await preparar();
    actualizarEstado(db, id, { estado: 'negociando' });
    expect(codigo(() => votar(db, deps, si(id, 'lucia')))?.status).toBe(409);
  });

  it('«no» sin motivos o con motivo desconocido da 422 {campo, motivo}[]', async () => {
    const { db, deps, id } = await preparar();
    const r = codigo(() => votar(db, deps, { ...si(id, 'lucia'), decision: 'no' }));
    expect(r?.status).toBe(422);
    expect(r?.errores).toEqual([{ campo: 'motivos', motivo: expect.any(String) }]);
    expect(codigo(() => votar(db, deps, { ...si(id, 'lucia'), decision: 'no', motivos: ['carisimo'] }))?.status).toBe(422);
    expect(db.prepare('SELECT COUNT(*) AS n FROM voto').get()).toEqual({ n: 0 });
  });

  it('comentario de 141 caracteres da 422; de 140 vale', async () => {
    const { db, deps, id } = await preparar();
    const r = codigo(() => votar(db, deps, { ...si(id, 'lucia'), comentario: 'x'.repeat(141) }));
    expect(r).toEqual({ status: 422, errores: [{ campo: 'comentario', motivo: expect.any(String) }] });
    expect(votar(db, deps, { ...si(id, 'lucia'), comentario: 'x'.repeat(140) }).reabre).toBe(false);
  });

  it('un agente que no participa da 422', async () => {
    const { db, deps, id } = await preparar();
    expect(codigo(() => votar(db, deps, si(id, 'ana')))?.status).toBe(422);
  });

  it('«no» reabre con semilla + version_plan, añade temporales al que rechaza y emite reapertura sin comentario', async () => {
    const { db, deps, id, q } = await preparar();
    const plan = q().plan_final as { plan_id: string; dia: string; hora_inicio: string; coste_pp: number };
    const antes = eventosDesde(db, id, 0).length;
    const r = votar(db, deps, { quedadaId: id, agenteId: 'marcos', decision: 'no', motivos: ['muy_caro'], comentario: 'nota-privada', via: 'mesa' });
    expect(r).toEqual({ reabre: true, semilla: SEMILLA + 1 });
    expect(q()).toMatchObject({ estado: 'negociando', reaperturas: 1, version_plan: 1, plan_final: null });
    const marcos = listarParticipantes(db, id).find((p) => p.agente_id === 'marcos')!;
    expect(marcos.temporales).toEqual([
      { tipo: 'excluir_opcion', plan_id: plan.plan_id, dia: plan.dia, hora: plan.hora_inicio },
      { tipo: 'coste_max', euros: Math.max(0, plan.coste_pp - 1) },
    ]);
    expect(listarParticipantes(db, id).find((p) => p.agente_id === 'lucia')!.temporales).toEqual([]);
    const nuevos = eventosDesde(db, id, 0).slice(antes);
    expect(nuevos.map((e) => e.tipo)).toEqual(['voto', 'reapertura']);
    expect(nuevos[1]).toMatchObject({ agente_id: 'marcos', version_plan: 1, payload: { reaperturas: 1, motivos: ['muy_caro'] } });
    expect(JSON.stringify(nuevos)).not.toContain('nota-privada');
  });

  it('tras dos reaperturas, el tercer «no» da 409 y el voto no se guarda', async () => {
    const { db, deps, id, q, renegociar } = await preparar();
    for (let i = 0; i < 2; i++) {
      const r = votar(db, deps, { quedadaId: id, agenteId: 'marcos', decision: 'no', motivos: ['otro'], comentario: null, via: 'mesa' });
      expect(r.reabre).toBe(true);
      await renegociar(r.reabre ? r.semilla : 0);
      expect(q().estado).toBe('esperando_aprobaciones');
    }
    expect(q()).toMatchObject({ reaperturas: 2, version_plan: 3 });
    const r = codigo(() => votar(db, deps, { quedadaId: id, agenteId: 'lucia', decision: 'no', motivos: ['lejos'], comentario: null, via: 'mesa' }));
    expect(r?.status).toBe(409);
    expect(votosVigentes(db, id)).toEqual([]);
    // El «sí» sigue valiendo.
    expect(votar(db, deps, si(id, 'lucia')).reabre).toBe(false);
  });

  it('todos «sí» dan aprobada con cerrada_el, motivo_cierre conservado, tokens anulados y evento cierre', async () => {
    const { db, deps, id, q } = await preparar();
    const motivo = q().motivo_cierre;
    const enlaces = generarEnlaces(db, deps, id);
    votar(db, deps, si(id, 'lucia'));
    votar(db, deps, si(id, 'marcos'));
    expect(q().estado).toBe('esperando_aprobaciones');
    expect(votar(db, deps, si(id, 'dani'))).toEqual({ reabre: false, estado: 'aprobada' });
    expect(q()).toMatchObject({ estado: 'aprobada', motivo_cierre: motivo, cerrada_el: AHORA.toISOString() });
    expect(leerTokens(db, id).every((t) => t.token_hash === null && t.token_emitido_el === null)).toBe(true);
    for (const e of enlaces) expect(resolverToken(db, id, tokenDe(e.url), AHORA)).toBeNull();
    expect(eventosDesde(db, id, 0).at(-1)).toMatchObject({ tipo: 'cierre', payload: { estado: 'aprobada', motivo } });
  });

  it('un voto sobre una versión antigua no cuenta', async () => {
    const { db, deps, id, q, renegociar } = await preparar();
    votar(db, deps, si(id, 'lucia'));
    votar(db, deps, si(id, 'dani'));
    const r = votar(db, deps, { quedadaId: id, agenteId: 'marcos', decision: 'no', motivos: ['otro'], comentario: null, via: 'mesa' });
    await renegociar(r.reabre ? r.semilla : 0);
    expect(q()).toMatchObject({ estado: 'esperando_aprobaciones', version_plan: 2 });
    expect(votosVigentes(db, id)).toEqual([]);
    votar(db, deps, si(id, 'marcos'));
    votar(db, deps, si(id, 'dani'));
    expect(q().estado).toBe('esperando_aprobaciones');
    votar(db, deps, si(id, 'lucia'));
    expect(q().estado).toBe('aprobada');
  });

  // Fallo inyectado después del primer evento (voto): el UPDATE de quedada aborta y la transacción se deshace.
  const romperQuedada = (db: ReturnType<typeof testApp>['deps']['db']) =>
    db.exec(`CREATE TRIGGER romper BEFORE UPDATE ON quedada BEGIN SELECT RAISE(ABORT, 'fallo inyectado'); END`);

  it('si «no» falla tras el primer evento, no se publica nada al bus ni cambia el log', async () => {
    const { db, deps, id, q } = await preparar();
    const recibidos: unknown[] = [];
    deps.bus.suscribir(id, (ev) => recibidos.push(ev));
    const antes = eventosDesde(db, id, 0);
    const quedadaAntes = q();
    romperQuedada(db);
    expect(() => votar(db, deps, { ...si(id, 'lucia'), decision: 'no', motivos: ['muy_caro'] })).toThrow('fallo inyectado');
    expect(recibidos).toEqual([]);
    expect(eventosDesde(db, id, 0)).toEqual(antes);
    expect(q()).toEqual(quedadaAntes);
    expect(db.prepare('SELECT COUNT(*) AS n FROM voto').get()).toEqual({ n: 0 });
  });

  it('si el cierre con todos «sí» falla, no se publican voto ni cierre', async () => {
    const { db, deps, id } = await preparar();
    votar(db, deps, si(id, 'lucia'));
    votar(db, deps, si(id, 'marcos'));
    const recibidos: unknown[] = [];
    deps.bus.suscribir(id, (ev) => recibidos.push(ev));
    const antes = eventosDesde(db, id, 0);
    romperQuedada(db);
    expect(() => votar(db, deps, si(id, 'dani'))).toThrow('fallo inyectado');
    expect(recibidos).toEqual([]);
    expect(eventosDesde(db, id, 0)).toEqual(antes);
  });

  it('con éxito, los eventos se publican al bus después del COMMIT y en orden', async () => {
    const { db, deps, id } = await preparar();
    const vistos: { tipo: string; enLog: boolean }[] = [];
    deps.bus.suscribir(id, (ev) => vistos.push({ tipo: ev.tipo, enLog: eventosDesde(db, id, ev.seq - 1).some((e) => e.seq === ev.seq) }));
    votar(db, deps, { ...si(id, 'lucia'), decision: 'no', motivos: ['muy_caro'] });
    expect(vistos).toEqual([
      { tipo: 'voto', enLog: true },
      { tipo: 'reapertura', enLog: true },
    ]);
    expect(db.isTransaction).toBe(false);
  });

  it('los eventos de la renegociación siguen el log con seq creciente sin pisar votos ni reapertura', async () => {
    const { db, deps, id, renegociar } = await preparar();
    const r = votar(db, deps, { quedadaId: id, agenteId: 'marcos', decision: 'no', motivos: ['otro'], comentario: null, via: 'mesa' });
    await renegociar(r.reabre ? r.semilla : 0);
    const evs = eventosDesde(db, id, 0);
    expect(evs.map((e) => e.seq)).toEqual(evs.map((_, i) => i + 1));
    const iReap = evs.findIndex((e) => e.tipo === 'reapertura');
    expect(evs.slice(iReap + 1).some((e) => e.tipo === 'plan_final' && e.version_plan === 1)).toBe(true);
  });
});
