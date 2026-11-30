import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { cargarPersonas } from '../contenido/cargar.js';
import { listarParticipantes } from '../quedadas/repo.js';
import { testApp } from '../testing.js';
import { esperarNegociacion } from './quedadas.js';

// La congelación ejecuta una negociación completa (ver quedadas.test.ts).
vi.setConfig({ testTimeout: 20_000 });

type T = ReturnType<typeof testApp>;
const enviar = (method: string, body?: unknown) => ({
  method,
  headers: { 'content-type': 'application/json' },
  ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
});
const personas = cargarPersonas();
const lucia = personas.find((p) => p.id === 'lucia')!;
const nuevo = (nombre = 'Pepa') => ({
  plantilla: 'lucia',
  personalidad: { ...lucia.personalidad, nombre, avatar: 'propio' },
  preferencias: { ...lucia.preferencias, presupuesto_max: 15 },
});
async function crear(t: T, body: unknown = nuevo()) {
  const res = await t.app.request('/api/agentes', enviar('POST', body));
  expect(res.status).toBe(201);
  return ((await res.json()) as { id: string }).id;
}

describe('GET /api/agentes', () => {
  it('lista las 4 personas sembradas con nombre, avatar, color, tono, origen y resumen', async () => {
    const { app } = testApp();
    const res = await app.request('/api/agentes');
    expect(res.status).toBe(200);
    const { agentes } = (await res.json()) as { agentes: Record<string, unknown>[] };
    expect(agentes.map((a) => a.id).sort()).toEqual(['ana', 'dani', 'lucia', 'marcos']);
    const l = agentes.find((a) => a.id === 'lucia')!;
    expect(l).toEqual({
      id: 'lucia',
      nombre: 'Lucía',
      avatar: 'lucia',
      color: '#A86F00',
      tono: 'entusiasta',
      origen: 'ejemplo',
      resumen: 'Hasta 30 € · cultura, comida, naturaleza · sin coche · a menos de 60 min',
    });
    for (const a of agentes) expect(Object.keys(a).sort()).toEqual(['avatar', 'color', 'id', 'nombre', 'origen', 'resumen', 'tono']);
  });

  it('no expone preferencias, líneas rojas ni tokens', async () => {
    const t = testApp();
    await crear(t);
    const texto = await (await t.app.request('/api/agentes')).text();
    for (const s of ['preferencias', 'lineas_rojas', 'presupuesto', 'token', 'muletillas', 'terquedad']) expect(texto).not.toContain(s);
  });

  it('AgenteResumen se define una sola vez, en web/src/lib/api.ts, y la ruta la importa con import type', () => {
    const ruta = readFileSync('src/routes/agentes.ts', 'utf8');
    expect(ruta).not.toMatch(/interface\s+AgenteResumen/);
    expect(ruta).toMatch(/import type \{[^}]*AgenteResumen[^}]*\} from '\.\.\/\.\.\/web\/src\/lib\/api\.js'/);
    expect(readFileSync('web/src/lib/api.ts', 'utf8')).toMatch(/export interface AgenteResumen/);
  });
});

describe('plantillas y catálogo de líneas rojas', () => {
  it('GET /api/plantillas devuelve las 4 personas de ejemplo con preferencias', async () => {
    const { app } = testApp();
    const res = await app.request('/api/plantillas');
    expect(res.status).toBe(200);
    const { plantillas } = (await res.json()) as { plantillas: { id: string; personalidad: unknown; preferencias: unknown }[] };
    expect(plantillas.map((p) => p.id).sort()).toEqual(['ana', 'dani', 'lucia', 'marcos']);
    expect(plantillas.find((p) => p.id === 'lucia')).toEqual({ id: 'lucia', personalidad: lucia.personalidad, preferencias: lucia.preferencias });
  });

  it('las plantillas no incluyen agentes propios', async () => {
    const t = testApp();
    await crear(t);
    const { plantillas } = (await (await t.app.request('/api/plantillas')).json()) as { plantillas: unknown[] };
    expect(plantillas).toHaveLength(4);
  });

  it('GET /api/lineas-rojas: 5 tipos con etiqueta, 6 intereses y los tipos del catálogo ordenados', async () => {
    const { app } = testApp();
    const r = (await (await app.request('/api/lineas-rojas')).json()) as {
      tipos: { tipo: string; etiqueta: string }[];
      intereses: string[];
      tipos_plan: string[];
    };
    expect(r.tipos.map((t) => t.tipo)).toEqual(['distancia_max', 'sin_coche', 'tipos_excluidos', 'coste_max', 'ambiente_obligatorio']);
    expect(r.tipos.find((t) => t.tipo === 'sin_coche')?.etiqueta).toBe('Sin coche');
    expect(r.intereses).toHaveLength(6);
    expect(r.tipos_plan).toContain('museo');
    expect(r.tipos_plan).toEqual([...r.tipos_plan].sort());
    expect(new Set(r.tipos_plan).size).toBe(r.tipos_plan.length);
  });
});

describe('crear, leer, editar, borrar y restaurar', () => {
  it('POST válido → 201 con id ag_…; sale en la lista como propio y en su ficha', async () => {
    const t = testApp();
    const id = await crear(t);
    expect(id).toMatch(/^ag_[A-Za-z0-9_-]{22}$/);
    const { agentes } = (await (await t.app.request('/api/agentes')).json()) as { agentes: { id: string; origen: string; nombre: string }[] };
    expect(agentes.at(-1)).toMatchObject({ id, origen: 'propio', nombre: 'Pepa' });
    const ficha = await t.app.request(`/api/agentes/${id}`);
    expect(ficha.status).toBe(200);
    expect(await ficha.json()).toEqual({ id, origen: 'propio', plantilla: 'lucia', ...(({ plantilla: _, ...r }) => r)(nuevo()) });
    const fila = t.deps.db.prepare('SELECT token_version, creado_el, actualizado_el FROM agente WHERE id = ?').get(id);
    expect(fila).toEqual({ token_version: 1, creado_el: '2026-01-01T10:00:00.000Z', actualizado_el: '2026-01-01T10:00:00.000Z' });
  });

  it('POST sin plantilla guarda plantilla null; con una plantilla que no es de ejemplo → 422', async () => {
    const t = testApp();
    const { plantilla: _, ...sin } = nuevo();
    const id = await crear(t, sin);
    expect(((await (await t.app.request(`/api/agentes/${id}`)).json()) as { plantilla: unknown }).plantilla).toBeNull();
    const res = await t.app.request('/api/agentes', enviar('POST', { ...nuevo(), plantilla: id.toLowerCase() }));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual([{ campo: 'plantilla', motivo: 'Esa plantilla no existe.' }]);
  });

  it('POST con nombre vacío, terquedad 9, presupuesto -5 y franja invertida → 422 con los 4 errores', async () => {
    const t = testApp();
    const b = nuevo();
    b.personalidad = { ...b.personalidad, nombre: '', terquedad: 9 };
    b.preferencias = { ...b.preferencias, presupuesto_max: -5, franjas: { sabado: [{ desde: '18:00', hasta: '10:00' }], domingo: [] } };
    const res = await t.app.request('/api/agentes', enviar('POST', b));
    expect(res.status).toBe(422);
    expect(await res.json()).toEqual([
      { campo: 'personalidad.nombre', motivo: 'El nombre es obligatorio.' },
      { campo: 'personalidad.terquedad', motivo: 'La terquedad va de 1 a 5.' },
      { campo: 'preferencias.presupuesto_max', motivo: 'El presupuesto no puede ser negativo.' },
      { campo: 'preferencias.franjas.sabado[0].hasta', motivo: 'La franja acaba antes de empezar: revisa la hora de fin.' },
    ]);
    expect(t.deps.db.prepare(`SELECT count(*) AS n FROM agente WHERE origen = 'propio'`).get()).toEqual({ n: 0 });
  });

  it('cuerpo no objeto o JSON roto → 422', async () => {
    const t = testApp();
    for (const body of ['{roto', '[]', '"hola"', 'null']) {
      const res = await t.app.request('/api/agentes', enviar('POST', body));
      expect(res.status, body).toBe(422);
      expect(Array.isArray(await res.json())).toBe(true);
    }
  });

  it('GET de un id que no existe → 404', async () => {
    const t = testApp();
    expect((await t.app.request('/api/agentes/ag_nada')).status).toBe(404);
    expect((await t.app.request('/api/agentes/ag_nada', enviar('PUT', nuevo()))).status).toBe(404);
    expect((await t.app.request('/api/agentes/ag_nada', { method: 'DELETE' })).status).toBe(404);
    expect((await t.app.request('/api/agentes/ag_nada/restaurar', { method: 'POST' })).status).toBe(404);
  });

  it('PUT cambia la ficha, conserva origen, plantilla y token_version, y responde 422 igual que POST', async () => {
    let ahora = new Date('2026-01-01T10:00:00Z');
    const t = testApp({ now: () => ahora });
    const id = await crear(t);
    ahora = new Date('2026-01-02T10:00:00Z');
    const cambio = nuevo('Pepa la nueva');
    const res = await t.app.request(`/api/agentes/${id}`, enviar('PUT', { ...cambio, plantilla: 'ana' }));
    expect(res.status).toBe(200);
    const ficha = (await (await t.app.request(`/api/agentes/${id}`)).json()) as { origen: string; plantilla: string; personalidad: { nombre: string } };
    expect(ficha).toMatchObject({ origen: 'propio', plantilla: 'lucia', personalidad: { nombre: 'Pepa la nueva' } });
    expect(t.deps.db.prepare('SELECT token_version, creado_el, actualizado_el FROM agente WHERE id = ?').get(id)).toEqual({
      token_version: 1,
      creado_el: '2026-01-01T10:00:00.000Z',
      actualizado_el: '2026-01-02T10:00:00.000Z',
    });
    const mal = await t.app.request(`/api/agentes/${id}`, enviar('PUT', { ...cambio, personalidad: { ...cambio.personalidad, nombre: '' } }));
    expect(mal.status).toBe(422);
    expect(await mal.json()).toEqual([{ campo: 'personalidad.nombre', motivo: 'El nombre es obligatorio.' }]);
    expect((await t.app.request(`/api/agentes/${id}`, enviar('PUT', '{roto'))).status).toBe(422);
  });

  it('DELETE de un propio → 204 y después 404; de uno de ejemplo → 409', async () => {
    const t = testApp();
    const id = await crear(t);
    expect((await t.app.request(`/api/agentes/${id}`, { method: 'DELETE' })).status).toBe(204);
    expect((await t.app.request(`/api/agentes/${id}`)).status).toBe(404);
    const res = await t.app.request('/api/agentes/lucia', { method: 'DELETE' });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: 'ejemplo' });
    expect((await t.app.request('/api/agentes/lucia')).status).toBe(200);
  });

  it('PUT de lucia y POST /restaurar devuelve su contenido original; restaurar un propio → 409', async () => {
    const t = testApp();
    const cambiada = { personalidad: { ...lucia.personalidad, nombre: 'Lucía 2' }, preferencias: { ...lucia.preferencias, presupuesto_max: 99 } };
    expect((await t.app.request('/api/agentes/lucia', enviar('PUT', cambiada))).status).toBe(200);
    expect(await (await t.app.request('/api/agentes/lucia')).json()).toMatchObject({ origen: 'ejemplo', plantilla: 'lucia', ...cambiada });
    const res = await t.app.request('/api/agentes/lucia/restaurar', { method: 'POST' });
    expect(res.status).toBe(200);
    const original = { id: 'lucia', origen: 'ejemplo', plantilla: 'lucia', personalidad: lucia.personalidad, preferencias: lucia.preferencias };
    expect(await res.json()).toEqual(original);
    expect(await (await t.app.request('/api/agentes/lucia')).json()).toEqual(original);
    const id = await crear(t);
    const propio = await t.app.request(`/api/agentes/${id}/restaurar`, { method: 'POST' });
    expect(propio.status).toBe(409);
    expect(await propio.json()).toEqual({ error: 'propio' });
  });
});

describe('agentes propios en quedadas', () => {
  it('congelación: editar y borrar un agente no cambia persona_json ni GET /api/quedadas/:id', async () => {
    const t = testApp();
    const id = await crear(t);
    const res = await t.app.request('/api/quedadas', enviar('POST', { agentes: [id, 'marcos'], sabado: '2026-01-03' }));
    expect(res.status).toBe(201);
    const q = ((await res.json()) as { id: string }).id;
    await esperarNegociacion(t.deps, q);
    const persona = () => t.deps.db.prepare('SELECT persona_json FROM participante WHERE quedada_id = ? AND agente_id = ?').get(q, id);
    const antes = { fila: persona(), vista: await (await t.app.request(`/api/quedadas/${q}`)).json() };
    expect(listarParticipantes(t.deps.db, q)[0]?.persona.personalidad.nombre).toBe('Pepa');
    expect((await t.app.request(`/api/agentes/${id}`, enviar('PUT', nuevo('Otra')))).status).toBe(200);
    expect({ fila: persona(), vista: await (await t.app.request(`/api/quedadas/${q}`)).json() }).toEqual(antes);
    expect((await t.app.request(`/api/agentes/${id}`, { method: 'DELETE' })).status).toBe(204);
    expect({ fila: persona(), vista: await (await t.app.request(`/api/quedadas/${q}`)).json() }).toEqual(antes);
  });

  it('un agente propio va a una quedada nueva y su agent card responde 200', async () => {
    const t = testApp();
    const id = await crear(t);
    const card = await t.app.request(`/agents/${id}/.well-known/agent-card.json`);
    expect(card.status).toBe(200);
    expect(((await card.json()) as { name: string }).name).toContain('Pepa');
    const res = await t.app.request('/api/quedadas', enviar('POST', { agentes: ['lucia', id], sabado: '2026-01-03' }));
    expect(res.status).toBe(201);
    const q = ((await res.json()) as { id: string }).id;
    await esperarNegociacion(t.deps, q);
    const vista = (await (await t.app.request(`/api/quedadas/${q}`)).json()) as { estado: string; participantes: { agente_id: string }[] };
    expect(vista.participantes.map((p) => p.agente_id)).toEqual(['lucia', id]);
    expect(vista.estado).not.toBe('cancelada');
  });
});
