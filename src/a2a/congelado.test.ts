import type { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { cargarCatalogo } from '../contenido/cargar.js';
import type { Temporal } from '../contenido/esquemas.js';
import { crearBus } from '../moderador/bus.js';
import { negociar } from '../moderador/negociacion.js';
import { anadirTemporales, crearQuedada, eventosDesde, insertarEvento } from '../quedadas/repo.js';
import { testApp } from '../testing.js';
import type { Turno } from './mensajes.js';

/**
 * Persona congelada de punta a punta: la transcripción de una quedada no cambia aunque el agente se edite o
 * se borre a mitad de negociación, ni al reanudarla. Cada caso compara con una ejecución de referencia con la
 * misma semilla y los mismos participantes (ids de quedada distintos).
 */

const SABADO = '2026-01-03';
const CATALOGO = cargarCatalogo();
const PARTICIPANTES = ['lucia', 'marcos', 'dani'];
const SEMILLA = 11;

/** Recibe la base y el agente que ya respondió el primer POST (su card pública ya está resuelta). */
type Intervencion = (db: DatabaseSync, primero: string) => void;

/** Edición que cambia la decisión: presupuesto 0 y líneas rojas que vetan casi todo. */
const editar: Intervencion = (db, _primero) => {
  for (const id of PARTICIPANTES) {
    const f = db.prepare('SELECT personalidad_json, preferencias_json FROM agente WHERE id = ?').get(id) as {
      personalidad_json: string;
      preferencias_json: string;
    };
    const per = { ...JSON.parse(f.personalidad_json), nombre: `${id}-editado`, terquedad: 1 };
    const pref = {
      ...JSON.parse(f.preferencias_json),
      presupuesto_max: 0,
      lineas_rojas: [
        { tipo: 'coste_max', euros: 0 },
        { tipo: 'distancia_max', minutos: 1 },
      ],
    };
    db.prepare('UPDATE agente SET personalidad_json = ?, preferencias_json = ? WHERE id = ?').run(JSON.stringify(per), JSON.stringify(pref), id);
  }
};
/** Solo se borra al que ya habló: el moderador cachea su card; la de otro daría 404 (limitación conocida). */
const borrar: Intervencion = (db, primero) => {
  db.prepare('DELETE FROM agente WHERE id = ?').run(primero);
};

function montar() {
  const t = testApp();
  let posts = 0;
  let primero = '';
  let intervencion: Intervencion | null = null;
  const base = async (req: Request): Promise<Response> => {
    const esA2A = req.method === 'POST' && /^\/agents\/[^/]+\/a2a$/.test(new URL(req.url).pathname);
    if (!esA2A) return t.app.fetch(req);
    posts += 1;
    if (posts === 1) primero = /^\/agents\/([^/]+)\/a2a$/.exec(new URL(req.url).pathname)![1]!;
    if (posts === 2 && intervencion) {
      intervencion(t.deps.db, primero);
      intervencion = null;
    }
    return t.app.fetch(req);
  };
  const m = {
    ...t,
    fetch: base,
    intervenirEnElSegundoPost: (i: Intervencion) => {
      intervencion = i;
    },
  };
  return m;
}
type Montada = ReturnType<typeof montar>;

function crear(t: Montada, id: string) {
  crearQuedada(t.deps.db, {
    id,
    sabado: SABADO,
    semilla: SEMILLA,
    maxRondas: t.deps.config.maxRondas,
    rapida: false,
    now: t.deps.now(),
    participantes: PARTICIPANTES,
  });
}

const correrNegociacion = (t: Montada, id: string) =>
  negociar({
    db: t.deps.db,
    bus: crearBus(),
    fetch: t.fetch,
    config: t.deps.config,
    catalogo: CATALOGO,
    now: t.deps.now,
    log: t.deps.log!,
    quedadaId: id,
    semilla: SEMILLA,
    version: 0,
  });

/** Transcripción comparable: sin `creado_el` y con el id de quedada normalizado. */
function transcripcion(t: Montada, id: string) {
  return eventosDesde(t.deps.db, id, 0).map((e) => {
    const { creado_el: _c, quedada_id: _q, ...resto } = e;
    return JSON.parse(JSON.stringify(resto).replaceAll(id, 'Q')) as unknown;
  });
}

async function referencia(temporales: Temporal[] = []) {
  const t = montar();
  crear(t, 'zq-ref');
  for (const x of temporales) anadirTemporales(t.deps.db, 'zq-ref', 'lucia', [x]);
  await correrNegociacion(t, 'zq-ref');
  return transcripcion(t, 'zq-ref');
}

describe('persona congelada a mitad de negociación', () => {
  it('1. editar el agente a mitad no cambia la transcripción', async () => {
    const ref = await referencia();
    const t = montar();
    crear(t, 'zq-otra');
    t.intervenirEnElSegundoPost(editar);
    await correrNegociacion(t, 'zq-otra');
    expect(transcripcion(t, 'zq-otra')).toEqual(ref);
    expect(ref.length).toBeGreaterThan(3);
  });

  it('2. borrar el agente a mitad no cambia la transcripción', async () => {
    const ref = await referencia();
    const t = montar();
    crear(t, 'zq-otra');
    t.intervenirEnElSegundoPost(borrar);
    await correrNegociacion(t, 'zq-otra');
    expect(transcripcion(t, 'zq-otra')).toEqual(ref);
  });

  it('3. reanudar tras editar reproduce los mismos seq y contenido', async () => {
    const t0 = montar();
    crear(t0, 'zq-ref');
    await correrNegociacion(t0, 'zq-ref');
    const ref = transcripcion(t0, 'zq-ref');

    const t = montar();
    crear(t, 'zq-otra');
    // Eventos parciales de la ejecución de referencia; la quedada sigue `negociando`.
    const completos = eventosDesde(t0.deps.db, 'zq-ref', 0);
    const parciales = completos.slice(0, Math.max(2, Math.floor(completos.length / 3)));
    for (const e of parciales) {
      insertarEvento(t.deps.db, { ...e, quedada_id: 'zq-otra', payload: JSON.parse(JSON.stringify(e.payload).replaceAll('zq-ref', 'zq-otra')) as unknown });
    }
    editar(t.deps.db, '');
    await correrNegociacion(t, 'zq-otra');
    expect(transcripcion(t, 'zq-otra')).toEqual(ref);
  });

  it('4. una quedada creada después de la edición usa la persona editada', async () => {
    const ref = await referencia();
    const t = montar();
    editar(t.deps.db, '');
    crear(t, 'zq-nueva');
    const f = t.deps.db.prepare("SELECT persona_json FROM participante WHERE quedada_id = 'zq-nueva' AND agente_id = 'lucia'").get() as {
      persona_json: string;
    };
    expect(JSON.parse(f.persona_json).preferencias.presupuesto_max).toBe(0);
    await correrNegociacion(t, 'zq-nueva');
    expect(transcripcion(t, 'zq-nueva')).not.toEqual(ref);
  });

  it('5. con temporales F4 añadidas, la copia las respeta', async () => {
    const temporales: Temporal[] = [
      { tipo: 'coste_max', euros: 5 },
      { tipo: 'energia_delta', delta: -1 },
    ];
    const ref = await referencia(temporales);
    const t = montar();
    crear(t, 'zq-otra');
    for (const x of temporales) anadirTemporales(t.deps.db, 'zq-otra', 'lucia', [x]);
    t.intervenirEnElSegundoPost(editar);
    await correrNegociacion(t, 'zq-otra');
    expect(transcripcion(t, 'zq-otra')).toEqual(ref);
  });

  it('los turnos del moderador llevan quedada_id (sanidad del montaje)', async () => {
    const t = montar();
    crear(t, 'zq-sana');
    const vistos: Turno[] = [];
    const base = t.fetch;
    t.fetch = async (req: Request) => {
      if (req.method === 'POST' && /\/a2a$/.test(new URL(req.url).pathname)) {
        const c = (await req.clone().json()) as { params: { message: { parts: { text: string }[] } } };
        vistos.push(JSON.parse(c.params.message.parts[0]!.text) as Turno);
      }
      return base(req);
    };
    await correrNegociacion(t, 'zq-sana');
    expect(vistos.length).toBeGreaterThan(0);
    expect(vistos.every((v) => v.quedada_id === 'zq-sana')).toBe(true);
  });
});
