import { describe, expect, it } from 'vitest';
import type { LineaRoja, Preferencias, Temporal } from '../contenido/esquemas.js';
import { comprobarFactibilidad, type Participante } from './factibilidad.js';
import { planDePrueba } from './fixtures.js';
import { CATEGORIAS, cumple, textoCategoria } from './filtro.js';
import { generarOpciones } from './opciones.js';

const SABADO = '2026-12-05';

function persona(nombre: string, lineas_rojas: LineaRoja[] = [], temporales: Temporal[] = [], cambios: Partial<Preferencias> = {}): Participante {
  return {
    nombre,
    prefs: {
      presupuesto_max: 100,
      intereses: [],
      energia: 2,
      franjas: { sabado: [{ desde: '00:00', hasta: '23:59' }], domingo: [{ desde: '00:00', hasta: '23:59' }] },
      ambiente: 'igual',
      lineas_rojas,
      ...cambios,
    },
    temporales,
  };
}

const horario = { sabado: [{ desde: '10:00', hasta: '14:00' }], domingo: [{ desde: '10:00', hasta: '14:00' }] };
const interiorBarato = planDePrueba({ id: 'prueba-int-1', ambiente: 'interior', coste_pp: 5, horario });
const interiorBarato2 = planDePrueba({ id: 'prueba-int-2', ambiente: 'interior', coste_pp: 8, horario });
const exteriorCaro = planDePrueba({ id: 'prueba-ext-1', ambiente: 'exterior', coste_pp: 20, horario });

const ana = persona('Ana', [{ tipo: 'coste_max', euros: 10 }, { tipo: 'sin_coche' }]);
const dani = persona('Dani', [{ tipo: 'ambiente_obligatorio', ambiente: 'exterior' }, { tipo: 'sin_coche' }]);

describe('comprobarFactibilidad', () => {
  it('caso factible devuelve todas las opciones válidas para todos', () => {
    const opciones = generarOpciones([interiorBarato, exteriorCaro], SABADO);
    const r = comprobarFactibilidad([ana, persona('Lucía')], opciones);
    expect(r.factible).toBe(true);
    if (!r.factible) return;
    expect(r.validas.length).toBeGreaterThan(0);
    expect(r.validas).toEqual(opciones.filter((o) => o.plan.id === interiorBarato.id));
  });

  it('Ana (coste máx. 10) + Dani (solo exterior) sin opciones comunes', () => {
    const opciones = generarOpciones([interiorBarato, interiorBarato2, exteriorCaro], SABADO);
    const r = comprobarFactibilidad([ana, dani], opciones);
    expect(r.factible).toBe(false);
    if (r.factible) return;
    expect(r.choques).toEqual([{ a: 'Ana', b: 'Dani' }]);
    expect(r.resumen).toBe('Ana: coste máx. 10 € · Dani: solo exterior');
    const porCat = Object.fromEntries(r.categorias.map((c) => [c.categoria, c.eliminadas]));
    expect(porCat).toEqual({
      ambiente_obligatorio: opciones.filter((o) => o.plan.ambiente === 'interior').length,
      coste_max: opciones.filter((o) => o.plan.coste_pp > 10).length,
    });
  });

  it('3 participantes sin pares en conflicto: choques vacío y resumen de los tres', () => {
    const a = planDePrueba({ id: 'prueba-a', tipo: 'tipo-a', coste_pp: 5, horario });
    const b = planDePrueba({ id: 'prueba-b', tipo: 'tipo-b', coste_pp: 5, horario });
    const c = planDePrueba({ id: 'prueba-c', tipo: 'tipo-c', coste_pp: 30, horario });
    const opciones = generarOpciones([a, b, c], SABADO);
    const r = comprobarFactibilidad(
      [
        persona('Uno', [{ tipo: 'tipos_excluidos', tipos: ['tipo-a'] }]),
        persona('Dos', [{ tipo: 'tipos_excluidos', tipos: ['tipo-b'] }]),
        persona('Tres', [{ tipo: 'coste_max', euros: 12 }]),
      ],
      opciones,
    );
    expect(r.factible).toBe(false);
    if (r.factible) return;
    expect(r.choques).toEqual([]);
    expect(r.resumen).toBe('Uno: sin tipo-a · Dos: sin tipo-b · Tres: coste máx. 12 €');
  });

  it('categorías ordenadas por opciones eliminadas, desempate por nombre', () => {
    const opciones = generarOpciones([interiorBarato, interiorBarato2, exteriorCaro], SABADO);
    const r = comprobarFactibilidad(
      [
        persona('Ana', [{ tipo: 'coste_max', euros: 6 }], [], { presupuesto_max: 6 }),
        persona('Dani', [{ tipo: 'ambiente_obligatorio', ambiente: 'exterior' }]),
      ],
      opciones,
    );
    expect(r.factible).toBe(false);
    if (r.factible) return;
    const n = opciones.length / 3; // mismas horas por plan
    expect(r.categorias).toEqual([
      { categoria: 'ambiente_obligatorio', eliminadas: 2 * n },
      { categoria: 'coste_max', eliminadas: 2 * n },
      { categoria: 'presupuesto', eliminadas: 2 * n },
    ]);
    for (let i = 1; i < r.categorias.length; i++)
      expect(r.categorias[i - 1]!.eliminadas).toBeGreaterThanOrEqual(r.categorias[i]!.eliminadas);
  });

  it('una temporal excluir_opcion vuelve infactible lo que era factible', () => {
    const plan = planDePrueba({ id: 'prueba-unico', duracion_min: 60, horario: { sabado: [{ desde: '10:00', hasta: '11:00' }], domingo: [] } });
    const opciones = generarOpciones([plan], SABADO);
    expect(opciones).toHaveLength(1);
    expect(comprobarFactibilidad([persona('Ana'), persona('Dani')], opciones).factible).toBe(true);
    const r = comprobarFactibilidad(
      [persona('Ana', [], [{ tipo: 'excluir_opcion', plan_id: plan.id, dia: 'sabado', hora: '10:00' }]), persona('Dani')],
      opciones,
    );
    expect(r.factible).toBe(false);
    if (r.factible) return;
    expect(r.choques).toEqual([{ a: 'Ana', b: 'Dani' }]);
    expect(r.resumen).toBe('Ana: no ese plan/hora');
  });

  it('una temporal coste_max vuelve infactible lo que era factible', () => {
    const opciones = generarOpciones([interiorBarato], SABADO);
    expect(comprobarFactibilidad([ana], opciones).factible).toBe(true);
    const r = comprobarFactibilidad([persona('Ana', [], [{ tipo: 'coste_max', euros: 4 }])], opciones);
    expect(r.factible).toBe(false);
    if (r.factible) return;
    expect(r.resumen).toBe('Ana: hoy máx. 4 €');
  });

  it('las válidas cumplen para todos', () => {
    const opciones = generarOpciones([interiorBarato, interiorBarato2, exteriorCaro], SABADO);
    const gente = [ana, persona('Lucía', [{ tipo: 'coste_max', euros: 6 }])];
    const r = comprobarFactibilidad(gente, opciones);
    expect(r.factible).toBe(true);
    if (!r.factible) return;
    for (const o of r.validas) for (const p of gente) expect(cumple(o, p.prefs, p.temporales).ok).toBe(true);
  });

  it('cada categoría tiene texto breve con el valor de su regla', () => {
    const p = persona(
      'X',
      [
        { tipo: 'distancia_max', minutos: 30 },
        { tipo: 'tipos_excluidos', tipos: ['museo', 'cine'] },
        { tipo: 'ambiente_obligatorio', ambiente: 'interior' },
      ],
      [
        { tipo: 'trayecto_max', minutos: 15 },
        { tipo: 'excluir_tipo', tipo_plan: 'paseo' },
      ],
      { presupuesto_max: 12.5 },
    );
    const textos = Object.fromEntries(CATEGORIAS.map((c) => [c, textoCategoria(c, p.prefs, p.temporales)]));
    expect(textos).toMatchObject({
      distancia_max: 'trayecto máx. 30 min',
      sin_coche: 'sin coche',
      tipos_excluidos: 'sin museo, cine',
      ambiente_obligatorio: 'solo interior',
      presupuesto: 'presupuesto 12,5 €',
      franja: 'franjas',
      temporal_trayecto: 'hoy trayecto máx. 15 min',
      temporal_tipo: 'hoy sin paseo',
    });
    for (const t of Object.values(textos)) expect(t.length).toBeGreaterThan(0);
  });

  it('opciones vacías no lanza: infactible con resumen', () => {
    const r = comprobarFactibilidad([ana, dani], []);
    expect(r).toEqual({ factible: false, choques: [], categorias: [], resumen: 'no hay opciones este fin de semana' });
  });
});
