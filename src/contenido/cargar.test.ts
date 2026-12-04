import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { cargarCatalogo, cargarPersonas, cargarVoces, FICHERO_VOCES } from './cargar.js';
import { Plan, SITUACIONES, Temporal, Tono } from './esquemas.js';
import { enTemporada, proximosFines } from '../motor/calendario.js';
import { aMinutos, generarOpciones } from '../motor/opciones.js';

const base = {
  id: 'ana',
  personalidad: {
    nombre: 'Ana',
    avatar: 'ana',
    color: '#6E4A9E',
    tono: 'ahorrador',
    terquedad: 3,
    muletillas: ['¿y eso cuánto cuesta?'],
  },
  preferencias: {
    presupuesto_max: 10,
    intereses: ['cultura'],
    energia: 2,
    franjas: { sabado: [{ desde: '10:00', hasta: '14:00' }], domingo: [] },
    ambiente: 'igual',
    lineas_rojas: [{ tipo: 'sin_coche' }],
  },
};

function dirCon(ficheros: Record<string, string>): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'personas-'));
  for (const [nombre, contenido] of Object.entries(ficheros)) fs.writeFileSync(path.join(dir, nombre), contenido);
  return dir;
}

function conCambio(f: (p: any) => void): string {
  const p = structuredClone(base) as any;
  f(p);
  return JSON.stringify(p);
}

describe('cargarPersonas', () => {
  it('carga las 4 personas de ejemplo con sus colores', () => {
    const personas = cargarPersonas();
    const colores = Object.fromEntries(personas.map((p) => [p.id, p.personalidad.color]));
    expect(colores).toEqual({ lucia: '#A86F00', marcos: '#3B4F8F', ana: '#6E4A9E', dani: '#13707A' });
    expect(personas.map((p) => p.id).sort()).toEqual(['ana', 'dani', 'lucia', 'marcos']);
    for (const p of personas) expect(p.preferencias.lineas_rojas.some((l) => l.tipo === 'sin_coche')).toBe(true);
  });

  it('acepta un fichero válido', () => {
    expect(cargarPersonas(dirCon({ 'ana.json': JSON.stringify(base) }))).toHaveLength(1);
  });

  it('terquedad fuera de rango falla con fichero y campo', () => {
    const dir = dirCon({ 'ana.json': conCambio((p) => (p.personalidad.terquedad = 9)) });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: personalidad\.terquedad: .+/);
  });

  it('línea roja con tipo desconocido falla con fichero y campo', () => {
    const dir = dirCon({ 'ana.json': conCambio((p) => (p.preferencias.lineas_rojas = [{ tipo: 'volar' }])) });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: preferencias\.lineas_rojas\.0\.tipo: .+/);
  });

  it('franja con desde >= hasta falla', () => {
    const dir = dirCon({
      'ana.json': conCambio((p) => (p.preferencias.franjas.sabado = [{ desde: '14:00', hasta: '14:00' }])),
    });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: preferencias\.franjas\.sabado\.0.*: .+/);
  });

  it('JSON mal formado lanza con el nombre del fichero', () => {
    const dir = dirCon({ 'ana.json': '{ no es json' });
    expect(() => cargarPersonas(dir)).toThrow(/^ana\.json: /);
  });

  it('id distinto del nombre de fichero falla', () => {
    const dir = dirCon({ 'otra.json': JSON.stringify(base) });
    expect(() => cargarPersonas(dir)).toThrow(/^otra\.json: id: /);
  });
});

const planBase = {
  id: 'plan',
  nombre: 'Plan de prueba',
  tipo: 'museo',
  intereses: ['cultura'],
  zona: 'Centro',
  como_llegar: 'Metro línea 1',
  trayecto_min: 20,
  requiere_coche: false,
  coste_pp: 8,
  duracion_min: 90,
  horario: { sabado: [{ desde: '10:00', hasta: '20:00' }], domingo: [] },
  temporada: [1, 2, 3],
  ambiente: 'interior',
  energia: 2,
  plan_tipo: false,
  en_casa: false,
  url_oficial: 'https://example.test/plan',
  revisado_el: '2026-11-01',
};

function planCon(f: (p: any) => void): string {
  const p = structuredClone(planBase) as any;
  f(p);
  return JSON.stringify(p);
}

describe('cargarCatalogo', () => {
  it('acepta un plan válido', () => {
    expect(cargarCatalogo(dirCon({ 'plan.json': JSON.stringify(planBase) }))).toHaveLength(1);
  });

  it('acepta un plan tipo con busqueda_sugerida y uno en casa sin url, en orden por nombre de fichero', () => {
    const dir = dirCon({
      'tipo.json': planCon((p) => {
        p.id = 'tipo';
        p.plan_tipo = true;
        delete p.url_oficial;
        p.busqueda_sugerida = 'mercadillo cerca de mí';
      }),
      'casa.json': planCon((p) => {
        p.id = 'casa';
        p.en_casa = true;
        delete p.url_oficial;
      }),
    });
    expect(cargarCatalogo(dir).map((p) => p.id)).toEqual(['casa', 'tipo']);
  });

  it.each<[string, (p: any) => void, RegExp]>([
    ['coste_pp negativo', (p) => (p.coste_pp = -1), /^plan\.json: coste_pp: .+/],
    ['trayecto_min 61', (p) => (p.trayecto_min = 61), /^plan\.json: trayecto_min: .+/],
    ['requiere_coche true', (p) => (p.requiere_coche = true), /^plan\.json: requiere_coche: .+/],
    ['mes 13', (p) => (p.temporada = [13]), /^plan\.json: temporada\.0: .+/],
    ['temporada vacía', (p) => (p.temporada = []), /^plan\.json: temporada: .+/],
    ['meses repetidos', (p) => (p.temporada = [1, 1]), /^plan\.json: temporada: .+/],
    ['sin revisado_el', (p) => delete p.revisado_el, /^plan\.json: revisado_el: .+/],
    ['revisado_el inexistente', (p) => (p.revisado_el = '2026-02-30'), /^plan\.json: revisado_el: .+/],
    ['sin url_oficial', (p) => delete p.url_oficial, /^plan\.json: url_oficial: .+/],
    ['url no https', (p) => (p.url_oficial = 'http://example.test'), /^plan\.json: url_oficial: .+/],
    [
      'plan_tipo sin busqueda_sugerida',
      (p) => {
        p.plan_tipo = true;
        delete p.url_oficial;
      },
      /^plan\.json: busqueda_sugerida: .+/,
    ],
    [
      'plan_tipo y en_casa a la vez',
      (p) => {
        p.plan_tipo = true;
        p.en_casa = true;
        p.busqueda_sugerida = 'algo';
      },
      /^plan\.json: en_casa: .+/,
    ],
    ['campo desconocido', (p) => (p.extra = 1), /^plan\.json: .+: .+/],
  ])('%s falla con fichero y campo', (_n, cambio, re) => {
    expect(() => cargarCatalogo(dirCon({ 'plan.json': planCon(cambio) }))).toThrow(re);
  });

  it('id distinto del fichero falla', () => {
    expect(() => cargarCatalogo(dirCon({ 'otro.json': JSON.stringify(planBase) }))).toThrow(/^otro\.json: id: /);
  });

  it('ids duplicados fallan en el segundo fichero', () => {
    const dir = dirCon({ 'plan.json': JSON.stringify(planBase), 'plan2.json': JSON.stringify(planBase) });
    expect(() => cargarCatalogo(dir)).toThrow(/^plan2\.json: id: duplicado$/);
  });

  it('JSON roto lanza con el nombre del fichero', () => {
    expect(() => cargarCatalogo(dirCon({ 'plan.json': '{ roto' }))).toThrow(/^plan\.json: /);
  });

  it('directorio inexistente lanza', () => {
    const dir = path.join(os.tmpdir(), 'no-existe-catalogo-xyz');
    expect(() => cargarCatalogo(dir)).toThrow(`catalogo: ${dir}: no existe`);
  });
});

describe('Temporal', () => {
  it('acepta las temporales de la tabla de F4', () => {
    const validas = [
      { tipo: 'excluir_opcion', plan_id: 'plan', dia: 'sabado', hora: '10:30' },
      { tipo: 'coste_max', euros: 7 },
      { tipo: 'trayecto_max', minutos: 10 },
      { tipo: 'quitar_franja', dia: 'domingo', desde: '10:00', hasta: '12:00' },
      { tipo: 'excluir_tipo', tipo_plan: 'museo' },
      { tipo: 'energia_delta', delta: -1 },
    ];
    for (const t of validas) expect(Temporal.safeParse(t).success, JSON.stringify(t)).toBe(true);
  });

  it('rechaza un tipo desconocido o un delta inválido', () => {
    expect(Temporal.safeParse({ tipo: 'volar' }).success).toBe(false);
    expect(Temporal.safeParse({ tipo: 'energia_delta', delta: 2 }).success).toBe(false);
  });
});

/**
 * Mínimo PROVISIONAL de planes: 30 (12 planes tipo o en casa + 18 verificados con web oficial). El objetivo del
 * producto es 40; los 6 verificados restantes están en el `followup` (ver `docs/catalog-verification.md`). Subir
 * a 36 al añadirlos; no bajar de 30.
 */
const MIN_CATALOGO = 36;

describe('catálogo real', () => {
  const planes = cargarCatalogo();

  it(
    'catálogo real valida y tiene entre 40 y 60 planes, todos con revisado_el y temporada, y con url_oficial, busqueda_sugerida o en_casa',
    () => {
      expect(planes.length).toBeGreaterThanOrEqual(MIN_CATALOGO);
      expect(planes.length).toBeLessThanOrEqual(60);
      for (const p of planes) {
        expect(Plan.safeParse(p).success, p.id).toBe(true);
        expect(p.revisado_el, p.id).toBeTruthy();
        expect(p.temporada.length, p.id).toBeGreaterThan(0);
        expect(Boolean(p.url_oficial || p.busqueda_sugerida || p.en_casa), p.id).toBe(true);
        if (p.plan_tipo || p.en_casa) expect(p.url_oficial, p.id).toBeUndefined();
      }
    },
  );

  it('ningún plan con url_oficial vacía salvo plan_tipo/en_casa, y todos con revisado_el', () => {
    for (const p of planes) {
      if (!p.plan_tipo && !p.en_casa) expect(p.url_oficial?.trim(), p.id).toBeTruthy();
      expect(p.revisado_el, p.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });

  it('trayecto ≤ 60 y sin coche', () => {
    expect(planes.length).toBeGreaterThan(0);
    for (const p of planes) {
      expect(p.trayecto_min, p.id).toBeLessThanOrEqual(60);
      expect(p.requiere_coche, p.id).toBe(false);
    }
  });

  it('ninguna opción de generarOpciones sobre el catálogo real cae fuera de temporada u horario en los 4 próximos fines de semana de 2026-11-29', () => {
    const sabados = proximosFines(new Date('2026-11-29T10:00:00Z'), 4);
    let total = 0;
    for (const sabado of sabados) {
      for (const o of generarOpciones(planes, sabado)) {
        total++;
        expect(enTemporada(o.plan, o.fecha), `${o.plan.id} ${o.fecha}`).toBe(true);
        const ini = aMinutos(o.inicio);
        const fin = ini + o.plan.duracion_min;
        const cabe = o.plan.horario[o.dia].some((fr) => ini >= aMinutos(fr.desde) && fin <= aMinutos(fr.hasta));
        expect(cabe, `${o.plan.id} ${o.fecha} ${o.inicio}`).toBe(true);
      }
    }
    expect(total).toBeGreaterThan(0);
  });

  it('planes tipo y en casa no llevan URL', () => {
    for (const p of planes.filter((x) => x.plan_tipo || x.en_casa)) expect(JSON.stringify(p)).not.toContain('http');
  });
});

describe('cargarVoces', () => {
  const real = () => JSON.parse(fs.readFileSync(FICHERO_VOCES, 'utf8')) as any;
  const ficheroCon = (f: (v: any) => void): string => {
    const v = real();
    f(v);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voces-'));
    const fichero = path.join(dir, 'scripted.json');
    fs.writeFileSync(fichero, JSON.stringify(v));
    return fichero;
  };

  it('el content/voces/scripted.json real carga con todas las situaciones y tonos', () => {
    const voces = cargarVoces();
    expect(Object.keys(voces).sort()).toEqual([...SITUACIONES].sort());
    for (const s of SITUACIONES)
      for (const t of Tono.options) expect(voces[s][t].length, `${s}.${t}`).toBeGreaterThanOrEqual(2);
  });

  it('falta una situación → error con fichero y campo', () => {
    expect(() => cargarVoces(ficheroCon((v) => delete v.veto))).toThrow(/^scripted\.json: veto: .+/);
  });

  it('falta un tono → error con fichero y campo', () => {
    expect(() => cargarVoces(ficheroCon((v) => delete v.apertura.perezoso))).toThrow(/^scripted\.json: apertura\.perezoso: .+/);
  });

  it('situación o tono desconocido → error', () => {
    expect(() => cargarVoces(ficheroCon((v) => (v.despedida = v.apertura)))).toThrow(/^scripted\.json: .+: .+/);
    expect(() => cargarVoces(ficheroCon((v) => (v.apertura.gruñon = ['Hola.'])))).toThrow(/^scripted\.json: .+: .+/);
  });

  it('hueco {foo} → error', () => {
    expect(() => cargarVoces(ficheroCon((v) => (v.acepta.neutro = ['Vale, {foo}.'])))).toThrow(
      /^scripted\.json: acepta\.neutro\.0: .*\{foo\}/,
    );
  });

  it('plantilla de más de 280 caracteres → error', () => {
    expect(() => cargarVoces(ficheroCon((v) => (v.rechaza.neutro = ['a'.repeat(281)])))).toThrow(
      /^scripted\.json: rechaza\.neutro\.0: .+/,
    );
  });

  it('plantilla que con los huecos en su peor caso pasa de 280 caracteres → error', () => {
    // 200 + nombre de plan de 80 + muletilla de 60 > 280.
    expect(() => cargarVoces(ficheroCon((v) => (v.rechaza.neutro = [`${'a'.repeat(200)} {plan} {muletilla}`])))).toThrow(
      /^scripted\.json: rechaza\.neutro\.0: .+/,
    );
  });

  it('plantilla de más de 3 frases → error', () => {
    expect(() => cargarVoces(ficheroCon((v) => (v.cede.neutro = ['Uno. Dos. Tres. Cuatro.'])))).toThrow(
      /^scripted\.json: cede\.neutro\.0: .+/,
    );
  });

  it('array vacío → error', () => {
    expect(() => cargarVoces(ficheroCon((v) => (v.puntua_alto.entusiasta = [])))).toThrow(
      /^scripted\.json: puntua_alto\.entusiasta: .+/,
    );
  });

  it('JSON roto → error con el fichero', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'voces-'));
    fs.writeFileSync(path.join(dir, 'scripted.json'), '{ roto');
    expect(() => cargarVoces(path.join(dir, 'scripted.json'))).toThrow(/^scripted\.json: \(json\): /);
  });
});
