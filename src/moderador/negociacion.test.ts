import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import type { Respuesta, Turno } from '../a2a/mensajes.js';
import { cargarCatalogo, cargarPersonas } from '../contenido/cargar.js';
import type { Persona, Preferencias, Temporal } from '../contenido/esquemas.js';
import { cumple } from '../motor/filtro.js';
import { generarOpciones } from '../motor/opciones.js';
import { crearQuedada, eventosDesde, leerQuedada, type Evento } from '../quedadas/repo.js';
import { testApp } from '../testing.js';
import { crearBus } from './bus.js';
import { aOpcionesMotor } from './guardia.js';
import { MAX_MENSAJES, negociar } from './negociacion.js';

const SABADO = '2026-01-03';
const CATALOGO = cargarCatalogo();
const PERSONAS = cargarPersonas();
const ejemplo = (id: string) => PERSONAS.find((p) => p.id === id)!;

type Modificar = (agente: string, turno: Turno, r: Respuesta) => Respuesta;

/**
 * App de test con `fetch` instrumentado: cuenta los POST A2A, puede retrasar respuestas y reescribir la parte
 * estructurada de un agente (para simular agentes que mienten o no responden).
 */
function montar(over: Parameters<typeof testApp>[0] = {}) {
  const t = testApp(over);
  const posts: { agente: string; ronda: number }[] = [];
  const opciones: { modificar?: Modificar; retraso?: (agente: string, n: number) => number } = {};
  const fetch = async (req: Request): Promise<Response> => {
    const m = /^\/agents\/([^/]+)\/a2a$/.exec(new URL(req.url).pathname);
    if (req.method !== 'POST' || !m) return t.app.fetch(req);
    const agente = m[1]!;
    const cuerpo = (await req.clone().json()) as { params: { message: { parts: { text: string }[] } } };
    const turno = JSON.parse(cuerpo.params.message.parts[0]!.text) as Turno;
    posts.push({ agente, ronda: turno.ronda });
    const n = posts.filter((p) => p.agente === agente).length;
    const espera = opciones.retraso?.(agente, n) ?? 0;
    if (espera > 0) await new Promise((ok) => setTimeout(ok, espera));
    const res = await t.app.fetch(req);
    if (!opciones.modificar || res.status !== 200) return res;
    const json = (await res.json()) as { result?: { message: { parts: { text: string }[] } } };
    if (json.result) {
      const parte = json.result.message.parts[0]!;
      parte.text = JSON.stringify(opciones.modificar(agente, turno, JSON.parse(parte.text) as Respuesta));
    }
    return Response.json(json);
  };
  return { ...t, fetch, posts, opciones };
}

type Montada = ReturnType<typeof montar>;

function insertarAgente(db: DatabaseSync, p: Persona) {
  db.prepare(
    `INSERT OR REPLACE INTO agente (id, origen, plantilla, personalidad_json, preferencias_json, token_version, creado_el, actualizado_el)
     VALUES (?, 'propio', NULL, ?, ?, 1, '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
  ).run(p.id, JSON.stringify(p.personalidad), JSON.stringify(p.preferencias));
}

let contador = 0;
async function correr(t: Montada, participantes: string[], o: { semilla?: number; maxMensajes?: number; id?: string } = {}) {
  const id = o.id ?? `q${++contador}`;
  crearQuedada(t.deps.db, {
    id,
    sabado: SABADO,
    semilla: o.semilla ?? 7,
    maxRondas: t.deps.config.maxRondas,
    rapida: false,
    now: t.deps.now(),
    participantes,
  });
  const bus = crearBus();
  const vistos: Evento[] = [];
  bus.suscribir(id, (e) => vistos.push(e));
  const r = await negociar({
    db: t.deps.db,
    bus,
    fetch: t.fetch,
    config: t.deps.config,
    catalogo: CATALOGO,
    now: t.deps.now,
    log: t.deps.log!,
    quedadaId: id,
    semilla: o.semilla ?? 7,
    version: 0,
    ...(o.maxMensajes ? { maxMensajes: o.maxMensajes } : {}),
  });
  return { id, r, eventos: eventosDesde(t.deps.db, id, 0), vistos, quedada: leerQuedada(t.deps.db, id)! };
}

type PlanFinal = { plan_id: string; plan_id_2?: string; dia: 'sabado' | 'domingo'; hora_inicio: string; etiqueta?: string; explicacion?: string };

function cumpleTodos(plan: PlanFinal, personas: { preferencias: Preferencias }[]) {
  const ops = aOpcionesMotor({ ...plan, duracion_min: 1, coste_pp: 0, zona: 'x' }, CATALOGO, SABADO)!;
  return personas.every((p) => ops.every((o) => cumple(o, p.preferencias).ok));
}

const textos = (evs: Evento[]) => evs.filter((e) => e.tipo === 'moderador').map((e) => (e.payload as { texto: string }).texto);

describe('negociar: escenarios', () => {
  it('los POST A2A llevan el quedada_id de la quedada', async () => {
    const t = montar();
    const vistos: unknown[] = [];
    const base = t.fetch;
    t.fetch = async (req: Request) => {
      if (req.method === 'POST' && /\/a2a$/.test(new URL(req.url).pathname)) {
        const c = (await req.clone().json()) as { params: { message: { parts: { text: string }[] } } };
        vistos.push((JSON.parse(c.params.message.parts[0]!.text) as { quedada_id?: string }).quedada_id);
      }
      return base(req);
    };
    const { id } = await correr(t, ['lucia', 'marcos']);
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos.every((v) => v === id)).toBe(true);
  });

  it('2 caseros y 1 aventurero con 30 €: plan final en ≤ max_rondas que cumple a los tres', async () => {
    const t = montar();
    const marcos = ejemplo('marcos');
    const dani = ejemplo('dani');
    const personas: Persona[] = [
      { ...marcos, id: 'casero-1', personalidad: { ...marcos.personalidad, nombre: 'Casero Uno' } },
      { ...marcos, id: 'casero-2', personalidad: { ...marcos.personalidad, nombre: 'Casero Dos', terquedad: 2 } },
      { ...dani, id: 'aventurero', preferencias: { ...dani.preferencias, presupuesto_max: 30 } },
    ];
    for (const p of personas) insertarAgente(t.deps.db, p);
    const { r, eventos, quedada } = await correr(t, personas.map((p) => p.id));
    expect(quedada.estado).toBe('esperando_aprobaciones');
    expect(quedada.version_plan).toBe(1);
    expect(['acuerdo', 'votacion']).toContain(quedada.motivo_cierre);
    expect(r.rondas).toBeLessThanOrEqual(6);
    expect(cumpleTodos(quedada.plan_final as PlanFinal, personas)).toBe(true);
    expect(textos(eventos)[0]).toBe('Ronda 1. Cada uno trae su propuesta.');
    expect(eventos.map((e) => e.seq)).toEqual(eventos.map((_, i) => i + 1));
    expect(eventos.at(-2)!.tipo).toBe('plan_final');
    expect(eventos.at(-1)).toMatchObject({ tipo: 'cierre', payload: { estado: 'esperando_aprobaciones' } });
    expect(eventos.every((e) => e.creado_el === '2026-01-01T10:00:00.000Z')).toBe(true);
  });

  it('líneas rojas incompatibles: cierre sin_plan con el mensaje literal y las restricciones que chocan', async () => {
    const t = montar();
    const base = ejemplo('lucia');
    const amplia = { desde: '00:00', hasta: '23:59' };
    const prefs = (ambiente: 'interior' | 'exterior'): Preferencias => ({
      ...base.preferencias,
      presupuesto_max: 1000,
      franjas: { sabado: [amplia], domingo: [amplia] },
      lineas_rojas: [{ tipo: 'ambiente_obligatorio', ambiente }],
    });
    insertarAgente(t.deps.db, { id: 'dentro', personalidad: { ...base.personalidad, nombre: 'Dentro' }, preferencias: prefs('interior') });
    insertarAgente(t.deps.db, { id: 'fuera', personalidad: { ...base.personalidad, nombre: 'Fuera' }, preferencias: prefs('exterior') });
    const { eventos, quedada } = await correr(t, ['dentro', 'fuera']);
    expect(quedada).toMatchObject({ estado: 'sin_acuerdo', motivo_cierre: 'sin_plan', plan_final: null });
    expect(t.posts).toHaveLength(0);
    const aviso = eventos.find((e) => e.tipo === 'moderador')!;
    expect(aviso.payload).toMatchObject({
      texto: 'No hay ningún plan que cumpla las líneas rojas de todos',
      choques: [{ a: 'Dentro', b: 'Fuera' }],
    });
    const { resumen } = aviso.payload as { resumen: string };
    expect(resumen).toContain('Dentro: solo interior');
    expect(resumen).toContain('Fuera: solo exterior');
    expect(eventos.at(-1)).toMatchObject({ tipo: 'cierre', payload: { estado: 'sin_acuerdo', motivo: 'sin_plan' } });
  });

  it('un agente que tarda más que TURNO_TIMEOUT_MS: «X no responde» y el turno cuenta como rechazo', async () => {
    const t = montar({ config: { turnoTimeoutMs: 40 } });
    t.opciones.retraso = (agente, n) => (agente === 'marcos' && n === 2 ? 150 : 0);
    const { eventos, quedada } = await correr(t, ['lucia', 'marcos', 'dani']);
    expect(textos(eventos)).toContain('Marcos no responde');
    expect(quedada.estado).toBe('esperando_aprobaciones');
    const aviso = eventos.find((e) => e.tipo === 'moderador' && (e.payload as { texto: string }).texto === 'Marcos no responde')!;
    expect(aviso.agente_id).toBe('marcos');
  });

  it('dos timeouts seguidos del mismo agente: cancelada con agente_no_responde', async () => {
    const t = montar({ config: { turnoTimeoutMs: 40 } });
    t.opciones.retraso = (agente) => (agente === 'dani' ? 150 : 0);
    const { eventos, quedada } = await correr(t, ['lucia', 'marcos', 'dani']);
    expect(textos(eventos).filter((x) => x === 'Dani no responde')).toHaveLength(2);
    expect(quedada).toMatchObject({ estado: 'cancelada', motivo_cierre: 'agente_no_responde', plan_final: null });
    expect(eventos.at(-1)).toMatchObject({ tipo: 'cierre', payload: { estado: 'cancelada', motivo: 'agente_no_responde' } });
  });

  it('al llegar al tope de mensajes se descarta el siguiente y se pasa a votación', async () => {
    expect(MAX_MENSAJES).toBe(300);
    const t = montar();
    const { eventos, quedada } = await correr(t, ['lucia', 'marcos', 'dani'], { maxMensajes: 4 });
    expect(t.posts).toHaveLength(4);
    expect(eventos.filter((e) => e.tipo === 'agente')).toHaveLength(4);
    expect(eventos.find((e) => e.tipo === 'descartado')!.payload).toMatchObject({ motivo: 'max_mensajes' });
    expect(quedada).toMatchObject({ estado: 'esperando_aprobaciones', motivo_cierre: 'votacion' });
  });

  it('sin acuerdo al agotar las rondas: «Elegido por votación» con su explicación', async () => {
    const t = montar();
    // Marcos nunca acepta: rechaza siempre y no contraoferta.
    t.opciones.modificar = (agente, _turno, r) => (agente === 'marcos' && _turno.ronda > 1 ? { voz: r.voz, puntuaciones: r.puntuaciones, decision: { tipo: 'rechaza' } } : r);
    const { r, quedada, eventos } = await correr(t, ['lucia', 'marcos', 'dani']);
    expect(r.rondas).toBe(6);
    expect(quedada.motivo_cierre).toBe('votacion');
    const plan = quedada.plan_final as PlanFinal;
    expect(plan.etiqueta).toBe('Elegido por votación');
    expect(plan.explicacion).toMatch(/^es el que menos disgusta al que más disgusta: puntuación mínima \d+\/10$/);
    expect(eventos.find((e) => e.tipo === 'plan_final')!.payload).toMatchObject({ etiqueta: 'Elegido por votación' });
    expect(cumpleTodos(plan, ['lucia', 'marcos', 'dani'].map(ejemplo))).toBe(true);
  });

  it('la guardia descarta una propuesta que viola una línea roja de un tercero aunque todos la acepten', async () => {
    const t = montar();
    const [lucia, marcos, dani] = ['lucia', 'marcos', 'dani'].map(ejemplo) as [Persona, Persona, Persona];
    // Opción que vale a Lucía y a Dani pero viola una línea roja de Marcos.
    const trampa = generarOpciones(CATALOGO, SABADO).find(
      (o) => cumple(o, lucia.preferencias).ok && cumple(o, dani.preferencias).ok && !cumple(o, marcos.preferencias).ok,
    )!;
    expect(trampa).toBeDefined();
    const opcionTrampa = {
      plan_id: trampa.plan.id,
      dia: trampa.dia,
      hora_inicio: trampa.inicio,
      duracion_min: trampa.plan.duracion_min,
      coste_pp: trampa.plan.coste_pp,
      zona: trampa.plan.zona,
    };
    t.opciones.modificar = (agente, turno, r) => {
      if (turno.ronda === 1 && agente === 'lucia') return { ...r, opcion: opcionTrampa, decision: { tipo: 'contraoferta' } };
      const viva = turno.propuestas.find((p) => p.opcion.plan_id === opcionTrampa.plan_id && p.opcion.hora_inicio === opcionTrampa.hora_inicio);
      if (!viva || agente === 'lucia') return r;
      // Marcos «miente»: no veta y acepta la trampa.
      return {
        voz: r.voz,
        puntuaciones: r.puntuaciones.map((p) => (p.propuesta_id === viva.id ? { propuesta_id: viva.id, puntos: 10, motivo: 'vale' } : p)),
        decision: { tipo: 'acepta', propuesta_id: viva.id },
      };
    };
    const { eventos, quedada } = await correr(t, ['lucia', 'marcos', 'dani']);
    const descarte = eventos.find((e) => e.tipo === 'descartado')!;
    expect(descarte.payload).toMatchObject({ motivo: 'guardia' });
    expect((descarte.payload as { violaciones: { agente_id: string }[] }).violaciones.map((v) => v.agente_id)).toContain('marcos');
    expect(quedada.estado).toBe('esperando_aprobaciones');
    const plan = quedada.plan_final as PlanFinal;
    expect(plan.plan_id === opcionTrampa.plan_id && plan.hora_inicio === opcionTrampa.hora_inicio && plan.dia === opcionTrampa.dia).toBe(false);
    expect(cumpleTodos(plan, [lucia, marcos, dani])).toBe(true);
  });

  it('una respuesta no válida da descartado sin copiar su contenido', async () => {
    const t = montar();
    t.opciones.modificar = (agente, turno, r) =>
      agente === 'dani' && turno.ronda === 2 ? ({ ...r, voz: 'CONTENIDO-MALICIOSO '.repeat(30) } as Respuesta) : r;
    const { eventos, quedada } = await correr(t, ['lucia', 'marcos', 'dani']);
    const d = eventos.find((e) => e.tipo === 'descartado')!;
    expect(d).toMatchObject({ agente_id: 'dani', payload: { motivo: 'respuesta_no_valida' } });
    expect(JSON.stringify(eventos)).not.toContain('CONTENIDO-MALICIOSO');
    expect(quedada.estado).toBe('esperando_aprobaciones');
  });

  it('un 401 del agente da descartado sin token ni cabeceras', async () => {
    const t = montar();
    t.deps.db.prepare('UPDATE agente SET token_version = 2 WHERE id = ?').run('marcos');
    // El agente valida contra la versión nueva: el moderador también la lee, así que sigue funcionando.
    const ok = await correr(t, ['lucia', 'marcos']);
    expect(ok.eventos.some((e) => e.tipo === 'descartado')).toBe(false);
    // Con un fetch que quita el Bearer, el agente responde 401.
    const t2 = montar();
    const fetchOriginal = t2.fetch;
    t2.fetch = async (req) => {
      const h = new Headers(req.headers);
      if (new URL(req.url).pathname === '/agents/marcos/a2a') h.delete('authorization');
      return fetchOriginal(new Request(req, { headers: h }));
    };
    const { eventos } = await correr(t2, ['lucia', 'marcos']);
    const d = eventos.filter((e) => e.tipo === 'descartado');
    expect(d.length).toBeGreaterThan(0);
    expect(d[0]).toMatchObject({ agente_id: 'marcos', payload: { motivo: 'no_autorizado' } });
    expect(JSON.stringify(eventos).toLowerCase()).not.toContain('bearer');
  });

  it('MAX_RONDAS=3 cambia el tope de rondas', async () => {
    const t = montar({ config: { maxRondas: 3 } });
    t.opciones.modificar = (agente, turno, r) => (agente === 'marcos' && turno.ronda > 1 ? { voz: r.voz, puntuaciones: r.puntuaciones, decision: { tipo: 'rechaza' } } : r);
    const { r, quedada } = await correr(t, ['lucia', 'marcos', 'dani']);
    expect(quedada.max_rondas).toBe(3);
    expect(r.rondas).toBe(3);
    expect(Math.max(...t.posts.map((p) => p.ronda))).toBe(3);
    expect(quedada.motivo_cierre).toBe('votacion');
  });

  it('pausa TURNO_PAUSA_MS entre eventos solo si es > 0', async () => {
    const t = montar({ config: { turnoPausaMs: 5 } });
    const inicio = performance.now();
    const { eventos } = await correr(t, ['lucia', 'marcos']);
    expect(performance.now() - inicio).toBeGreaterThanOrEqual(5 * (eventos.length - 1) - 1);
  });
});

describe('negociar: reapertura', () => {
  const TODO_EL_DIA: Temporal[] = [
    { tipo: 'quitar_franja', dia: 'sabado', desde: '00:00', hasta: '23:59' },
    { tipo: 'quitar_franja', dia: 'domingo', desde: '00:00', hasta: '23:59' },
  ];
  async function conTemporales(version: number) {
    const t = montar();
    const id = `reap${++contador}`;
    const { db } = t.deps;
    crearQuedada(db, { id, sabado: SABADO, semilla: 7, maxRondas: 6, rapida: false, now: t.deps.now(), participantes: ['lucia', 'marcos'] });
    db.prepare('UPDATE quedada SET version_plan = ?, reaperturas = ? WHERE id = ?').run(version, version, id);
    db.prepare('UPDATE participante SET temporales_json = ? WHERE quedada_id = ? AND agente_id = ?').run(JSON.stringify(TODO_EL_DIA), id, 'marcos');
    await negociar({
      db,
      bus: crearBus(),
      fetch: t.fetch,
      config: t.deps.config,
      catalogo: CATALOGO,
      now: t.deps.now,
      log: t.deps.log!,
      quedadaId: id,
      semilla: 8,
      version,
    });
    return { eventos: eventosDesde(db, id, 0), quedada: leerQuedada(db, id)!, posts: t.posts };
  }

  it('reapertura sin plan posible: texto exacto y cierre sin_plan_reapertura', async () => {
    const { eventos, quedada, posts } = await conTemporales(1);
    expect(quedada).toMatchObject({ estado: 'sin_acuerdo', motivo_cierre: 'sin_plan_reapertura' });
    expect(quedada.cerrada_el).toBe('2026-01-01T10:00:00.000Z');
    expect(posts).toHaveLength(0);
    expect(textos(eventos)).toEqual(['Con este cambio no queda ningún plan que os valga a todos']);
    expect(eventos.at(-1)).toMatchObject({ tipo: 'cierre', version_plan: 1, payload: { estado: 'sin_acuerdo', motivo: 'sin_plan_reapertura' } });
  });

  it('con version = 0 no cambia nada: sin_plan y su texto de siempre', async () => {
    const { eventos, quedada } = await conTemporales(0);
    expect(quedada).toMatchObject({ estado: 'sin_acuerdo', motivo_cierre: 'sin_plan' });
    expect(textos(eventos)).toEqual(['No hay ningún plan que cumpla las líneas rojas de todos']);
  });
});

describe('negociar: cierre atómico de plan_final', () => {
  async function lanzar(t: Montada, id: string, version: number, bus = crearBus()) {
    return negociar({
      db: t.deps.db,
      bus,
      fetch: t.fetch,
      config: t.deps.config,
      catalogo: CATALOGO,
      now: t.deps.now,
      log: t.deps.log!,
      quedadaId: id,
      semilla: 7,
      version,
    });
  }
  function crear(t: Montada, version: number) {
    const id = `atom${++contador}`;
    crearQuedada(t.deps.db, { id, sabado: SABADO, semilla: 7, maxRondas: 6, rapida: false, now: t.deps.now(), participantes: ['lucia', 'marcos'] });
    if (version > 0) t.deps.db.prepare('UPDATE quedada SET version_plan = ?, reaperturas = ? WHERE id = ?').run(version, version, id);
    return id;
  }
  const firma = (evs: Evento[]) => evs.map((e) => `${e.seq}:${e.tipo}:${e.version_plan}`);

  it('caso feliz: estado coherente y plan_final y cierre al bus tras el COMMIT, en orden', async () => {
    const t = montar();
    const id = crear(t, 0);
    const bus = crearBus();
    const vistos: { tipo: string; estado: string | undefined }[] = [];
    bus.suscribir(id, (e) => vistos.push({ tipo: e.tipo, estado: leerQuedada(t.deps.db, id)?.estado }));
    await lanzar(t, id, 0, bus);
    const q = leerQuedada(t.deps.db, id)!;
    expect(q.estado).toBe('esperando_aprobaciones');
    expect(q.version_plan).toBe(1);
    expect(q.plan_final).not.toBeNull();
    expect(['acuerdo', 'votacion']).toContain(q.motivo_cierre);
    const finales = vistos.filter((v) => v.tipo === 'plan_final' || v.tipo === 'cierre');
    expect(finales.map((v) => v.tipo)).toEqual(['plan_final', 'cierre']);
    expect(finales.every((v) => v.estado === 'esperando_aprobaciones')).toBe(true);
  });

  for (const version of [0, 2]) {
    it(`caída antes del COMMIT (version ${version}): nada a medias y la reanudación llega a version + 1 con los mismos seq`, async () => {
      const limpia = montar();
      const idLimpio = crear(limpia, version);
      await lanzar(limpia, idLimpio, version);
      const esperado = firma(eventosDesde(limpia.deps.db, idLimpio, 0));

      const t = montar();
      const id = crear(t, version);
      const { db } = t.deps;
      db.exec(`CREATE TRIGGER romper BEFORE INSERT ON evento WHEN NEW.tipo = 'cierre' BEGIN SELECT RAISE(ABORT, 'fallo inyectado'); END`);
      const bus = crearBus();
      const vistos: string[] = [];
      bus.suscribir(id, (e) => vistos.push(e.tipo));
      await expect(lanzar(t, id, version, bus)).rejects.toThrow('fallo inyectado');
      const q = leerQuedada(db, id)!;
      expect(q).toMatchObject({ estado: 'negociando', version_plan: version, plan_final: null, motivo_cierre: null });
      const guardados = eventosDesde(db, id, 0).map((e) => e.tipo);
      expect(guardados).not.toContain('plan_final');
      expect(guardados).not.toContain('cierre');
      expect(vistos).not.toContain('plan_final');
      expect(vistos).not.toContain('cierre');

      db.exec('DROP TRIGGER romper');
      await lanzar(t, id, version);
      expect(leerQuedada(db, id)).toMatchObject({ estado: 'esperando_aprobaciones', version_plan: version + 1 });
      expect(firma(eventosDesde(db, id, 0))).toEqual(esperado);
    });
  }
});
