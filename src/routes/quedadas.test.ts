import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../config.js';
import { crearQuedada, eventosDesde, insertarEvento, leerQuedada, listarParticipantes } from '../quedadas/repo.js';
import { testApp } from '../testing.js';
import { busDe, esperarNegociacion, reanudarNegociaciones } from './quedadas.js';

// Cada caso ejecuta una negociación completa; en la suite comparte CPU con las 200 semillas de
// negociacion.propiedades.test.ts y los 5 s por defecto dan timeouts intermitentes.
vi.setConfig({ testTimeout: 20_000 });

type EventoSSE ={ id: string; event: string; data: string };

/** Lee eventos SSE hasta que `hasta` devuelva true (por defecto, el `cierre`) y cancela la lectura. */
async function leerSSE(res: Response, hasta: (e: EventoSSE) => boolean = (e) => e.event === 'cierre'): Promise<EventoSSE[]> {
  const lector = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  const evs: EventoSSE[] = [];
  for (;;) {
    const { value, done } = await lector.read();
    if (done) return evs;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const bloque = buf.slice(0, i);
      buf = buf.slice(i + 2);
      const e: EventoSSE = { id: '', event: '', data: '' };
      for (const linea of bloque.split('\n')) {
        const m = /^(id|event|data): ?(.*)$/.exec(linea);
        if (m) e[m[1] as keyof EventoSSE] = m[2]!;
      }
      if (!e.event) continue;
      evs.push(e);
      if (hasta(e)) {
        await lector.cancel();
        return evs;
      }
    }
  }
}

const json = (body: unknown) => ({ method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

async function crear(t: ReturnType<typeof testApp>, body: unknown = { agentes: ['lucia', 'marcos'], sabado: '2026-01-03' }) {
  const res = await t.app.request('/api/quedadas', json(body));
  expect(res.status).toBe(201);
  const { id } = (await res.json()) as { id: string };
  return id;
}

describe('POST /api/quedadas', () => {
  it('201 {id} y la negociación termina en esperando_aprobaciones', async () => {
    const t = testApp();
    const id = await crear(t);
    expect(id).toMatch(/^[A-Za-z0-9_-]{22}$/);
    await esperarNegociacion(t.deps, id);
    const q = leerQuedada(t.deps.db, id)!;
    expect(q).toMatchObject({ estado: 'esperando_aprobaciones', max_rondas: 6, rapida: false, version_plan: 1 });
    expect(Number.isInteger(q.semilla)).toBe(true);
    expect(listarParticipantes(t.deps.db, id).map((p) => p.agente_id)).toEqual(['lucia', 'marcos']);
  });

  it('usa MAX_RONDAS de la config', async () => {
    const t = testApp({ config: { maxRondas: 3 } });
    const id = await crear(t);
    await esperarNegociacion(t.deps, id);
    expect(leerQuedada(t.deps.db, id)!.max_rondas).toBe(3);
    expect(Math.max(...eventosDesde(t.deps.db, id, 0).map((e) => e.ronda))).toBeLessThanOrEqual(3);
  });

  it.each([
    ['1 agente', { agentes: ['lucia'], sabado: '2026-01-03' }, 'agentes'],
    ['4 agentes', { agentes: ['lucia', 'marcos', 'ana', 'dani'], sabado: '2026-01-03' }, 'agentes'],
    ['agentes repetidos', { agentes: ['lucia', 'lucia'], sabado: '2026-01-03' }, 'agentes'],
    ['agente inexistente', { agentes: ['lucia', 'nadie'], sabado: '2026-01-03' }, 'agentes'],
    ['sábado pasado', { agentes: ['lucia', 'marcos'], sabado: '2025-12-27' }, 'sabado'],
    ['no es sábado', { agentes: ['lucia', 'marcos'], sabado: '2026-01-04' }, 'sabado'],
    ['sin sábado', { agentes: ['lucia', 'marcos'] }, 'sabado'],
  ])('%s → 422 con el campo', async (_caso, body, campo) => {
    const t = testApp();
    const res = await t.app.request('/api/quedadas', json(body));
    expect(res.status).toBe(422);
    const errores = (await res.json()) as { campo: string; motivo: string }[];
    expect(errores.map((e) => e.campo)).toContain(campo);
    expect(errores.every((e) => typeof e.motivo === 'string' && e.motivo.length > 0)).toBe(true);
    expect((t.deps.db.prepare('SELECT COUNT(*) AS n FROM quedada').get() as { n: number }).n).toBe(0);
  });

  it('cuerpo que no es JSON → 422', async () => {
    const t = testApp();
    const res = await t.app.request('/api/quedadas', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{' });
    expect(res.status).toBe(422);
  });

  it('si la negociación falla: log.warn sin datos sensibles y estado cancelada', async () => {
    const t = testApp();
    // Un secreto A2A corrupto hace que negociar rechace.
    t.deps.db.prepare("UPDATE meta SET value = 'secreto-corrupto' WHERE key = 'a2a_secret'").run();
    t.deps.db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('a2a_secret', 'secreto-corrupto')").run();
    const id = await crear(t);
    await esperarNegociacion(t.deps, id);
    expect(leerQuedada(t.deps.db, id)!.estado).toBe('cancelada');
    const avisos = t.lineas.filter((l) => (JSON.parse(l) as { nivel?: string }).nivel === 'warn');
    expect(avisos.length).toBeGreaterThan(0);
    expect(t.lineas.join('\n')).not.toContain('secreto-corrupto');
    const evs = eventosDesde(t.deps.db, id, 0);
    const ultimo = evs.at(-1)!;
    expect(ultimo.tipo).toBe('cierre');
    expect(ultimo.payload).toEqual({ estado: 'cancelada', motivo: 'error_interno' });
    expect(new Set(evs.map((e) => e.seq)).size).toBe(evs.length);
    expect(JSON.stringify(evs)).not.toContain('secreto-corrupto');
  });

  it('un fallo interno guarda motivo_cierre error_interno, coherente con el evento cierre', async () => {
    const t = testApp();
    t.deps.db.exec(`CREATE TRIGGER romper BEFORE INSERT ON evento WHEN NEW.tipo = 'moderador' BEGIN SELECT RAISE(ABORT, 'fallo inyectado'); END`);
    const id = await crear(t);
    await esperarNegociacion(t.deps, id);
    const res = await t.app.request(`/api/quedadas/${id}`);
    const q = (await res.json()) as { estado: string; motivo_cierre: string | null; cerrada_el: string | null; plan_final: unknown };
    expect(q).toMatchObject({ estado: 'cancelada', motivo_cierre: 'error_interno', plan_final: null });
    expect(q.cerrada_el).not.toBeNull();
    const ultimo = eventosDesde(t.deps.db, id, 0).at(-1)!;
    expect(ultimo.tipo).toBe('cierre');
    expect(ultimo.payload).toEqual({ estado: 'cancelada', motivo: q.motivo_cierre });
    expect(JSON.stringify(ultimo)).not.toContain('fallo inyectado');
  });

  it('si la negociación falla, el SSE abierto termina en cierre y no se cuelga', async () => {
    const t = testApp();
    t.deps.db.prepare("UPDATE meta SET value = 'secreto-corrupto' WHERE key = 'a2a_secret'").run();
    t.deps.db.prepare("INSERT OR IGNORE INTO meta (key, value) VALUES ('a2a_secret', 'secreto-corrupto')").run();
    const id = await crear(t);
    const res = await t.app.request(`/api/quedadas/${id}/eventos`);
    const lectura = leerSSE(res);
    await esperarNegociacion(t.deps, id);
    const evs = await lectura;
    const ultimo = evs.at(-1)!;
    expect(ultimo.event).toBe('cierre');
    expect((JSON.parse(ultimo.data) as { payload: unknown }).payload).toEqual({ estado: 'cancelada', motivo: 'error_interno' });
    expect(new Set(evs.map((e) => e.id)).size).toBe(evs.length);
  });
});

describe('POST /api/quedadas/rapida', () => {
  it('crea Lucía, Marcos y Dani para el próximo finde con rapida=1', async () => {
    const t = testApp();
    const res = await t.app.request('/api/quedadas/rapida', { method: 'POST' });
    expect(res.status).toBe(201);
    const { id } = (await res.json()) as { id: string };
    await esperarNegociacion(t.deps, id);
    const q = leerQuedada(t.deps.db, id)!;
    expect(q).toMatchObject({ rapida: true, sabado: '2026-01-03', estado: 'esperando_aprobaciones' });
    expect(listarParticipantes(t.deps.db, id).map((p) => p.agente_id)).toEqual(['lucia', 'marcos', 'dani']);
  });
});

describe('GET /api/quedadas/fines', () => {
  it('devuelve los 4 próximos sábados con el reloj fijo', async () => {
    const t = testApp();
    const res = await t.app.request('/api/quedadas/fines');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ fines: ['2026-01-03', '2026-01-10', '2026-01-17', '2026-01-24'] });
  });

  it('no se confunde con /:id ni crea una quedada «fines»', async () => {
    const t = testApp();
    const res = await t.app.request('/api/quedadas/fines');
    expect(await res.json()).not.toHaveProperty('error');
    expect(leerQuedada(t.deps.db, 'fines')).toBeNull();
    // /:id sigue funcionando para cualquier otro id.
    expect((await t.app.request('/api/quedadas/finesx')).status).toBe(404);
  });
});

describe('GET /api/quedadas/:id', () => {
  it('trae estado, plan y participantes con nombre, avatar y color, sin preferencias ni persona', async () => {
    const t = testApp();
    const id = await crear(t, { agentes: ['lucia', 'marcos', 'dani'], sabado: '2026-01-03' });
    await esperarNegociacion(t.deps, id);
    const res = await t.app.request(`/api/quedadas/${id}`);
    expect(res.status).toBe(200);
    const cuerpo = (await res.json()) as Record<string, unknown>;
    expect(cuerpo).toMatchObject({
      id,
      estado: 'esperando_aprobaciones',
      version_plan: 1,
      reaperturas: 0,
      rapida: false,
      puede_votar_en_mesa: true,
      participantes: [
        { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '#A86F00', orden: 0, local: true, temporales: [] },
        { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos', orden: 1 },
        { agente_id: 'dani', nombre: 'Dani', avatar: 'dani', orden: 2 },
      ],
    });
    expect(['acuerdo', 'votacion']).toContain(cuerpo.motivo_cierre);
    expect(cuerpo.plan_final).toMatchObject({ plan_id: expect.any(String) });
    const texto = JSON.stringify(cuerpo);
    for (const prohibido of ['preferencias', 'persona_json', 'presupuesto', 'lineas_rojas', 'franjas', 'terquedad', 'token'])
      expect(texto).not.toContain(prohibido);
  });

  it('puede_votar_en_mesa es false con MESA_APRUEBA=off', async () => {
    const t = testApp({ config: { mesaAprueba: false } });
    const id = await crear(t);
    await esperarNegociacion(t.deps, id);
    expect(((await (await t.app.request(`/api/quedadas/${id}`)).json()) as { puede_votar_en_mesa: boolean }).puede_votar_en_mesa).toBe(false);
  });

  it('404 si no existe, también el SSE', async () => {
    const t = testApp();
    expect((await t.app.request('/api/quedadas/no-existe')).status).toBe(404);
    expect((await t.app.request('/api/quedadas/no-existe/eventos')).status).toBe(404);
  });
});

describe('GET /api/quedadas/:id/eventos (SSE)', () => {
  async function terminada() {
    const t = testApp();
    const id = await crear(t);
    await esperarNegociacion(t.deps, id);
    return { t, id, total: eventosDesde(t.deps.db, id, 0) };
  }

  it('completo desde cero: id = seq, event = tipo, data = evento, sin duplicados', async () => {
    const { t, id, total } = await terminada();
    const res = await t.app.request(`/api/quedadas/${id}/eventos`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/event-stream');
    const evs = await leerSSE(res);
    expect(evs.map((e) => Number(e.id))).toEqual(total.map((e) => e.seq));
    expect(evs.map((e) => e.event)).toEqual(total.map((e) => e.tipo));
    const datos = JSON.parse(evs[1]!.data) as { seq: number; payload: unknown };
    expect(datos.seq).toBe(2);
    expect(datos.payload).toEqual(total[1]!.payload);
    expect(evs.map((e) => e.data).join('\n')).not.toContain('persona_json');
  });

  it('con Last-Event-ID: N reenvía solo seq > N', async () => {
    const { t, id, total } = await terminada();
    const res = await t.app.request(`/api/quedadas/${id}/eventos`, { headers: { 'Last-Event-ID': '5' } });
    const evs = await leerSSE(res);
    expect(evs.map((e) => Number(e.id))).toEqual(total.filter((e) => e.seq > 5).map((e) => e.seq));
  });

  it('con ?desde=N, que manda sobre Last-Event-ID', async () => {
    const { t, id, total } = await terminada();
    // La semilla es aleatoria: una negociación puede acabar en 8 eventos (acuerdo en la ronda 2). `desde` se
    // toma por debajo del total para que siempre quede el `cierre` por leer.
    const desde = total.length - 3;
    const evs = await leerSSE(await t.app.request(`/api/quedadas/${id}/eventos?desde=${desde}`));
    expect(evs.map((e) => Number(e.id))).toEqual(total.filter((e) => e.seq > desde).map((e) => e.seq));
    const ambos = await leerSSE(await t.app.request(`/api/quedadas/${id}/eventos?desde=3`, { headers: { 'Last-Event-ID': String(desde + 1) } }));
    expect(ambos.map((e) => Number(e.id))).toEqual(total.filter((e) => e.seq > 3).map((e) => e.seq));
  });

  it('evento en directo mientras corre, sin huecos ni duplicados, y se desuscribe al cerrar', async () => {
    const t = testApp({ config: { turnoPausaMs: 15 } });
    const id = await crear(t);
    const res = await t.app.request(`/api/quedadas/${id}/eventos`);
    const alConectar = eventosDesde(t.deps.db, id, 0).length;
    const evs = await leerSSE(res);
    await esperarNegociacion(t.deps, id);
    const total = eventosDesde(t.deps.db, id, 0);
    expect(alConectar).toBeLessThan(total.length);
    expect(evs.map((e) => Number(e.id))).toEqual(total.map((e) => e.seq));
    expect(new Set(evs.map((e) => e.id)).size).toBe(evs.length);
    await new Promise((ok) => setTimeout(ok, 10));
    expect(busDe(t.deps).suscriptores(id)).toBe(0);
  });

  it('reconexión a mitad con Last-Event-ID: la unión no tiene huecos ni duplicados', async () => {
    const t = testApp({ config: { turnoPausaMs: 10 } });
    const id = await crear(t);
    const primera = await leerSSE(await t.app.request(`/api/quedadas/${id}/eventos`), (e) => Number(e.id) >= 4);
    const ultimo = primera.at(-1)!.id;
    const segunda = await leerSSE(await t.app.request(`/api/quedadas/${id}/eventos`, { headers: { 'Last-Event-ID': ultimo } }));
    await esperarNegociacion(t.deps, id);
    const ids = [...primera, ...segunda].map((e) => Number(e.id));
    expect(ids).toEqual(eventosDesde(t.deps.db, id, 0).map((e) => e.seq));
  });
});

describe('reanudar', () => {
  const PARTICIPANTES = ['lucia', 'marcos', 'dani'];
  const nueva = (t: ReturnType<typeof testApp>, id: string, estado = 'negociando') => {
    crearQuedada(t.deps.db, { id, sabado: '2026-01-03', semilla: 4242, maxRondas: 6, rapida: false, now: t.deps.now(), participantes: PARTICIPANTES });
    if (estado !== 'negociando') t.deps.db.prepare('UPDATE quedada SET estado = ? WHERE id = ?').run(estado, id);
  };

  it('lleva una quedada a medias al mismo final, con el log idéntico y solo los eventos nuevos a los suscriptores', async () => {
    // Ejecución completa de referencia con la misma semilla.
    const ref = testApp();
    nueva(ref, 'q-ref');
    await reanudarNegociaciones(ref.deps, (r) => ref.app.fetch(r));
    const completa = eventosDesde(ref.deps.db, 'q-ref', 0);
    expect(completa.at(-1)!.tipo).toBe('cierre');
    const N = 9;
    expect(completa.length).toBeGreaterThan(N + 5);

    // Instalación «reiniciada» con los primeros N eventos ya escritos.
    const t = testApp();
    nueva(t, 'q-ref');
    nueva(t, 'q-cerrada', 'sin_acuerdo');
    for (const e of completa.slice(0, N)) insertarEvento(t.deps.db, e);
    const recibidos: number[] = [];
    busDe(t.deps).suscribir('q-ref', (e) => recibidos.push(e.seq));
    await reanudarNegociaciones(t.deps, (r) => t.app.fetch(r));

    const final = eventosDesde(t.deps.db, 'q-ref', 0);
    expect(final).toEqual(completa);
    expect(new Set(final.map((e) => e.seq)).size).toBe(final.length);
    expect(recibidos).toEqual(completa.slice(N).map((e) => e.seq));
    const [a, b] = [leerQuedada(ref.deps.db, 'q-ref')!, leerQuedada(t.deps.db, 'q-ref')!];
    expect(b).toMatchObject({ estado: a.estado, motivo_cierre: a.motivo_cierre, version_plan: a.version_plan, plan_final: a.plan_final });
    // Solo se reanudan las que están en negociando.
    expect(eventosDesde(t.deps.db, 'q-cerrada', 0)).toEqual([]);
  });

  it('una quedada ya completa no emite nada nuevo al reanudarla', async () => {
    const ref = testApp();
    nueva(ref, 'q1');
    await reanudarNegociaciones(ref.deps, (r) => ref.app.fetch(r));
    const t = testApp();
    nueva(t, 'q1');
    const completa = eventosDesde(ref.deps.db, 'q1', 0);
    for (const e of completa) insertarEvento(t.deps.db, e);
    const recibidos: number[] = [];
    busDe(t.deps).suscribir('q1', (e) => recibidos.push(e.seq));
    await reanudarNegociaciones(t.deps, (r) => t.app.fetch(r));
    expect(recibidos).toEqual([]);
    expect(eventosDesde(t.deps.db, 'q1', 0)).toEqual(completa);
    expect(leerQuedada(t.deps.db, 'q1')!.estado).toBe(leerQuedada(ref.deps.db, 'q1')!.estado);
  });
});

describe('avisos de configuración por el logger', () => {
  it('LLM_PROVIDER=ollama: arranca con scripted y deja un aviso en las líneas del logger', () => {
    const cfg = loadConfig({ LLM_PROVIDER: 'ollama' });
    const t = testApp({ config: { llmProvider: cfg.llmProvider, warnings: cfg.warnings } });
    const avisos = t.lineas.map((l) => JSON.parse(l) as { nivel?: string; msg?: string }).filter((l) => l.nivel === 'warn');
    expect(avisos.some((a) => a.msg?.includes('ollama'))).toBe(true);
  });

  it('el aviso de crearProveedor va por el logger, no por console.warn', () => {
    const t = testApp({ config: { llmProvider: 'ollama' as 'scripted' } });
    expect(t.lineas.some((l) => l.includes('warn') && l.includes('ollama'))).toBe(true);
  });
});

type Enlace = { agente_id: string; nombre: string; url: string };

/** Quedada creada por la API y ya en esperando_aprobaciones, con ayudantes para enlaces y votos de mesa. */
async function lista(over: Parameters<typeof testApp>[0] = {}, agentes = ['lucia', 'marcos', 'dani']) {
  const t = testApp(over);
  const id = await crear(t, { agentes, sabado: '2026-01-03' });
  await esperarNegociacion(t.deps, id);
  expect(leerQuedada(t.deps.db, id)!.estado).toBe('esperando_aprobaciones');
  const votoMesa = (body: unknown) => t.app.request(`/api/quedadas/${id}/votos`, json(body));
  const enlaces = async () => {
    const res = await t.app.request(`/api/quedadas/${id}/enlaces`, { method: 'POST' });
    return { res, enlaces: res.status === 200 ? ((await res.json()) as { enlaces: Enlace[] }).enlaces : [] };
  };
  return { t, id, votoMesa, enlaces };
}
const tk = (e: Enlace) => new URL(e.url).hash.slice(3);
const verAprobar = (t: ReturnType<typeof testApp>, id: string, token: string) =>
  t.app.request(`/api/aprobar/${id}`, { headers: { Authorization: `Bearer ${token}` } });

describe('enlaces y votos desde la mesa', () => {
  it('POST /enlaces devuelve los enlaces una sola vez y regenerar invalida los anteriores', async () => {
    const { t, id, enlaces } = await lista();
    const a = await enlaces();
    expect(a.res.headers.get('cache-control')).toBe('no-store');
    expect(a.enlaces.map((e) => e.agente_id)).toEqual(['lucia', 'marcos', 'dani']);
    expect(a.enlaces[0]!.url).toMatch(new RegExp(`^http://127\\.0\\.0\\.1:3000/aprobar/${id}#t=[A-Za-z0-9_-]{43}$`));
    expect((await verAprobar(t, id, tk(a.enlaces[0]!))).status).toBe(200);
    // Nada de los enlaces vuelve a salir por GET ni por eventos.
    const get = await (await t.app.request(`/api/quedadas/${id}`)).text();
    const evs = JSON.stringify(eventosDesde(t.deps.db, id, 0));
    for (const e of a.enlaces) for (const txt of [get, evs]) expect(txt).not.toContain(tk(e));
    const b = await enlaces();
    expect((await verAprobar(t, id, tk(a.enlaces[0]!))).status).toBe(401);
    expect((await verAprobar(t, id, tk(b.enlaces[0]!))).status).toBe(200);
  });

  it('POST /enlaces da 409 si la quedada está cerrada y 404 si no existe', async () => {
    const { t, id, enlaces } = await lista();
    t.deps.db.prepare(`UPDATE quedada SET estado = 'sin_acuerdo' WHERE id = ?`).run(id);
    expect((await enlaces()).res.status).toBe(409);
    expect((await t.app.request('/api/quedadas/no-existe/enlaces', { method: 'POST' })).status).toBe(404);
  });

  it('POST /votos con MESA_APRUEBA=off da 403', async () => {
    const { votoMesa } = await lista({ config: { mesaAprueba: false } });
    expect((await votoMesa({ agente_id: 'lucia', decision: 'si' })).status).toBe(403);
  });

  it('POST /votos con un participante no local da 403', async () => {
    const { t, id, votoMesa } = await lista();
    t.deps.db.prepare(`UPDATE participante SET local = 0 WHERE quedada_id = ? AND agente_id = 'dani'`).run(id);
    expect((await votoMesa({ agente_id: 'lucia', decision: 'si' })).status).toBe(403);
  });

  it('POST /votos con todo local funciona con las mismas reglas y cierra', async () => {
    const { t, id, votoMesa, enlaces } = await lista();
    const { enlaces: es } = await enlaces();
    expect((await votoMesa({ agente_id: 'lucia', decision: 'no' })).status).toBe(422);
    expect((await votoMesa({ agente_id: 'ana', decision: 'si' })).status).toBe(422);
    expect((await votoMesa({ decision: 'si' })).status).toBe(422);
    expect((await votoMesa({ agente_id: 'lucia', decision: 'si', comentario: 'solo-para-mi' })).status).toBe(200);
    expect((await votoMesa({ agente_id: 'lucia', decision: 'si' })).status).toBe(409);
    const get = (await (await t.app.request(`/api/quedadas/${id}`)).json()) as { votos: unknown[] };
    expect(get.votos).toEqual([{ agente_id: 'lucia', decision: 'si' }]);
    expect(JSON.stringify(get)).not.toContain('solo-para-mi');
    expect((await votoMesa({ agente_id: 'marcos', decision: 'si' })).status).toBe(200);
    const res = await votoMesa({ agente_id: 'dani', decision: 'si' });
    expect(await res.json()).toEqual({ estado: 'aprobada', reabre: false });
    expect(leerQuedada(t.deps.db, id)).toMatchObject({ estado: 'aprobada', cerrada_el: '2026-01-01T10:00:00.000Z' });
    expect(t.deps.db.prepare('SELECT DISTINCT via FROM voto WHERE quedada_id = ?').all(id)).toEqual([{ via: 'mesa' }]);
    expect((await verAprobar(t, id, tk(es[0]!))).status).toBe(401);
    expect((await votoMesa({ agente_id: 'dani', decision: 'si' })).status).toBe(409);
  });

  it('POST /votos «no» reabre la negociación con la semilla de reapertura, sin guardarla', async () => {
    const { t, id, votoMesa } = await lista();
    const q0 = leerQuedada(t.deps.db, id)!;
    const res = await votoMesa({ agente_id: 'marcos', decision: 'no', motivos: ['otro'] });
    expect(await res.json()).toEqual({ estado: 'negociando', reabre: true });
    await esperarNegociacion(t.deps, id);
    const q1 = leerQuedada(t.deps.db, id)!;
    expect(q1).toMatchObject({ version_plan: 2, reaperturas: 1, semilla: q0.semilla });
    expect(eventosDesde(t.deps.db, id, 0).filter((e) => e.version_plan === 1 && e.tipo === 'agente').length).toBeGreaterThan(0);
  });

  it('GET /:id trae votos de la versión vigente y ningún campo con «token»', async () => {
    const { t, id, enlaces } = await lista();
    await enlaces();
    const cuerpo = (await (await t.app.request(`/api/quedadas/${id}`)).json()) as { votos: unknown[] };
    expect(cuerpo.votos).toEqual([]);
    expect(JSON.stringify(cuerpo).toLowerCase()).not.toContain('token');
  });
});

describe('plan.ics y texto para WhatsApp', () => {
  it('plan.ics da 409 antes de aprobar y 200 con text/calendar después; 404 si no existe', async () => {
    const { t, id, votoMesa } = await lista();
    expect((await t.app.request(`/api/quedadas/${id}/plan.ics`)).status).toBe(409);
    expect((await t.app.request('/api/quedadas/no-existe/plan.ics')).status).toBe(404);
    for (const a of ['lucia', 'marcos', 'dani']) expect((await votoMesa({ agente_id: a, decision: 'si' })).status).toBe(200);
    const res = await t.app.request(`/api/quedadas/${id}/plan.ics`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/calendar; charset=utf-8');
    expect(res.headers.get('content-disposition')).toBe('attachment; filename="quedada.ics"');
    const ics = await res.text();
    expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
    expect(ics).toContain(`UID:${id}@quedada.local`);
  });

  it('texto da 200 text/plain con el plan, 409 sin plan final y 404 si no existe', async () => {
    const { t, id } = await lista();
    const res = await t.app.request(`/api/quedadas/${id}/texto`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toBe('text/plain; charset=utf-8');
    const plan = leerQuedada(t.deps.db, id)!.plan_final as { nombre: string };
    const texto = await res.text();
    expect(texto).toContain(`🎯 Qué: ${plan.nombre}`);
    expect(texto).toContain('€');
    t.deps.db.prepare('UPDATE quedada SET plan_final_json = NULL WHERE id = ?').run(id);
    expect((await t.app.request(`/api/quedadas/${id}/texto`)).status).toBe(409);
    expect((await t.app.request('/api/quedadas/no-existe/texto')).status).toBe(404);
  });
});

describe('GET /api/quedadas (historial)', () => {
  type Fila = {
    id: string;
    sabado: string;
    estado: string;
    motivo_cierre: string | null;
    rapida: boolean;
    creada_el: string;
    max_rondas: number;
    rondas: number;
    participantes: { agente_id: string; nombre: string; avatar: string; color: string; orden: number }[];
    plan: Record<string, unknown> | null;
  };
  const listar = async (t: ReturnType<typeof testApp>) => {
    const res = await t.app.request('/api/quedadas');
    expect(res.status).toBe(200);
    return (await res.json()) as Fila[];
  };
  const sinNegociar = (t: ReturnType<typeof testApp>, id: string) =>
    crearQuedada(t.deps.db, { id, sabado: '2026-01-10', semilla: 1, maxRondas: 6, rapida: false, now: t.deps.now(), participantes: ['lucia', 'ana'] });

  it('sin quedadas devuelve []', async () => {
    expect(await listar(testApp())).toEqual([]);
  });

  it('una quedada rápida terminada sale con su fecha, 3 participantes, el plan y esperando_aprobaciones', async () => {
    const t = testApp();
    const res = await t.app.request('/api/quedadas/rapida', { method: 'POST' });
    const { id } = (await res.json()) as { id: string };
    await esperarNegociacion(t.deps, id);
    const filas = await listar(t);
    expect(filas).toHaveLength(1);
    const f = filas[0]!;
    const q = leerQuedada(t.deps.db, id)!;
    const plan = q.plan_final as Record<string, unknown>;
    expect(f).toMatchObject({ id, sabado: '2026-01-03', estado: 'esperando_aprobaciones', rapida: true, max_rondas: 6, creada_el: q.creada_el });
    expect(f.motivo_cierre).toBe(q.motivo_cierre);
    expect(f.participantes).toEqual([
      { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '#A86F00', orden: 0 },
      expect.objectContaining({ agente_id: 'marcos', nombre: 'Marcos', orden: 1 }),
      expect.objectContaining({ agente_id: 'dani', nombre: 'Dani', orden: 2 }),
    ]);
    expect(f.plan).toEqual({
      nombre: plan.nombre,
      dia: plan.dia,
      fecha: plan.fecha,
      hora_inicio: plan.hora_inicio,
      coste_pp: plan.coste_pp,
      zona: plan.zona,
      motivo: plan.motivo,
    });
    expect(f.rondas).toBe(Math.max(...eventosDesde(t.deps.db, id, 0).map((e) => e.ronda)));
    expect(f.rondas).toBeGreaterThan(0);
    expect(f.rondas).toBeLessThanOrEqual(6);
  });

  it('aprobada, sin_acuerdo (plan null) y cancelada salen con su estado, de la más reciente a la más antigua', async () => {
    let ms = Date.parse('2026-01-01T10:00:00Z');
    const t = testApp({ now: () => new Date(ms) });
    const aprobada = await crear(t, { agentes: ['lucia', 'marcos', 'dani'], sabado: '2026-01-03' });
    await esperarNegociacion(t.deps, aprobada);
    for (const a of ['lucia', 'marcos', 'dani'])
      expect((await t.app.request(`/api/quedadas/${aprobada}/votos`, json({ agente_id: a, decision: 'si' }))).status).toBe(200);
    ms += 60_000;
    sinNegociar(t, 'sin-acuerdo');
    t.deps.db.prepare("UPDATE quedada SET estado = 'sin_acuerdo', motivo_cierre = 'sin_plan' WHERE id = ?").run('sin-acuerdo');
    ms += 60_000;
    sinNegociar(t, 'cancelada');
    t.deps.db.prepare("UPDATE quedada SET estado = 'cancelada' WHERE id = ?").run('cancelada');

    const filas = await listar(t);
    expect(filas.map((f) => [f.id, f.estado])).toEqual([
      ['cancelada', 'cancelada'],
      ['sin-acuerdo', 'sin_acuerdo'],
      [aprobada, 'aprobada'],
    ]);
    expect(filas[1]).toMatchObject({ plan: null, motivo_cierre: 'sin_plan', rondas: 0 });
    expect(filas[2]!.plan).toMatchObject({ nombre: expect.any(String) });
    const fechas = filas.map((f) => f.creada_el);
    expect([...fechas].sort().reverse()).toEqual(fechas);
  });

  it('con la misma creada_el desempata por id (descendente)', async () => {
    const t = testApp();
    for (const id of ['b', 'c', 'a']) sinNegociar(t, id);
    expect((await listar(t)).map((f) => f.id)).toEqual(['c', 'b', 'a']);
  });

  it('no expone preferencias, líneas rojas, persona_json, tokens, hashes ni comentarios de votos', async () => {
    const { t, id, enlaces, votoMesa } = await lista();
    await enlaces();
    expect((await votoMesa({ agente_id: 'lucia', decision: 'si', comentario: 'secreto-del-voto' })).status).toBe(200);
    const texto = await (await t.app.request('/api/quedadas')).text();
    expect(texto).toContain(id);
    for (const prohibido of ['preferencias', 'lineas_rojas', 'persona_json', 'token', 'hash', 'secreto-del-voto', 'comentario', 'presupuesto'])
      expect(texto).not.toContain(prohibido);
  });

  it('/fines y /:id siguen funcionando', async () => {
    const t = testApp();
    const id = await crear(t);
    await esperarNegociacion(t.deps, id);
    expect(await (await t.app.request('/api/quedadas/fines')).json()).toHaveProperty('fines');
    expect(await (await t.app.request(`/api/quedadas/${id}`)).json()).toMatchObject({ id });
  });
});
