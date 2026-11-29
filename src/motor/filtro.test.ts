import { describe, expect, it } from 'vitest';
import type { Dia, Franja, LineaRoja, Plan, Preferencias, Temporal } from '../contenido/esquemas.js';
import { CATALOGO_PRUEBA, EXTERIOR_BARATO, INTERIOR_CARO, planDePrueba } from './fixtures.js';
import { CATEGORIAS, cumple, type Categoria } from './filtro.js';
import { aMinutos, generarOpciones, type Opcion } from './opciones.js';
import { mulberry32 } from './prng.js';

const TODO_EL_DIA: Franja[] = [{ desde: '00:00', hasta: '23:59' }];

function prefs(cambios: Partial<Preferencias> = {}): Preferencias {
  return {
    presupuesto_max: 100,
    intereses: [],
    energia: 2,
    franjas: { sabado: TODO_EL_DIA, domingo: TODO_EL_DIA },
    ambiente: 'igual',
    lineas_rojas: [],
    ...cambios,
  };
}

function op(plan: Plan, inicio = '10:00', dia: Dia = 'sabado'): Opcion {
  return { plan, dia, fecha: dia === 'sabado' ? '2026-12-05' : '2026-12-06', inicio };
}

function categorias(o: Opcion, p: Preferencias, t: Temporal[] = []): Categoria[] {
  const r = cumple(o, p, t);
  return r.ok ? [] : r.violaciones.map((v) => v.categoria);
}

// coste 8, trayecto 20, interior, tipo museo, 90 min.
const PLAN = planDePrueba({ id: 'prueba-filtro', tipo: 'museo', coste_pp: 8, trayecto_min: 20, duracion_min: 90 });

describe('cumple', () => {
  it('una opción válida da {ok: true}', () => {
    expect(cumple(op(PLAN), prefs())).toEqual({ ok: true });
  });

  describe('líneas rojas', () => {
    const casos: [Categoria, LineaRoja, LineaRoja][] = [
      ['distancia_max', { tipo: 'distancia_max', minutos: 19 }, { tipo: 'distancia_max', minutos: 20 }],
      ['tipos_excluidos', { tipo: 'tipos_excluidos', tipos: ['cine', 'museo'] }, { tipo: 'tipos_excluidos', tipos: ['cine'] }],
      ['coste_max', { tipo: 'coste_max', euros: 7 }, { tipo: 'coste_max', euros: 8 }],
      ['ambiente_obligatorio', { tipo: 'ambiente_obligatorio', ambiente: 'exterior' }, { tipo: 'ambiente_obligatorio', ambiente: 'interior' }],
    ];
    it.each(casos)('%s rechaza solo con su categoría y deja pasar en el límite', (cat, viola, pasa) => {
      expect(categorias(op(PLAN), prefs({ lineas_rojas: [viola] }))).toEqual([cat]);
      expect(cumple(op(PLAN), prefs({ lineas_rojas: [pasa] }))).toEqual({ ok: true });
    });

    it('sin_coche rechaza un plan que requiere coche (defensa aunque el esquema lo impida)', () => {
      const conCoche = { ...PLAN, requiere_coche: true } as unknown as Plan;
      expect(categorias(op(conCoche), prefs({ lineas_rojas: [{ tipo: 'sin_coche' }] }))).toEqual(['sin_coche']);
      expect(cumple(op(PLAN), prefs({ lineas_rojas: [{ tipo: 'sin_coche' }] }))).toEqual({ ok: true });
    });

    it('detalle legible y estable', () => {
      const r = cumple(op(PLAN), prefs({ lineas_rojas: [{ tipo: 'coste_max', euros: 7.5 }] }));
      expect(r).toEqual({ ok: false, violaciones: [{ categoria: 'coste_max', detalle: 'coste 8 € > máx. 7,5 €' }] });
    });
  });

  describe('presupuesto', () => {
    it('sin línea coste_max', () => {
      expect(categorias(op(PLAN), prefs({ presupuesto_max: 7 }))).toEqual(['presupuesto']);
      expect(cumple(op(PLAN), prefs({ presupuesto_max: 8 }))).toEqual({ ok: true });
    });

    it('con línea coste_max devuelve ambas', () => {
      expect(categorias(op(PLAN), prefs({ presupuesto_max: 7, lineas_rojas: [{ tipo: 'coste_max', euros: 5 }] }))).toEqual([
        'coste_max',
        'presupuesto',
      ]);
      expect(
        categorias(op(PLAN), prefs({ presupuesto_max: 7, lineas_rojas: [{ tipo: 'coste_max', euros: 50 }] })),
      ).toEqual(['presupuesto']);
    });
  });

  describe('franja', () => {
    const p = prefs({ franjas: { sabado: [{ desde: '10:00', hasta: '12:00' }], domingo: [] } });
    it('cabe justo', () => {
      expect(cumple(op(PLAN, '10:30'), p)).toEqual({ ok: true });
    });
    it('empieza antes', () => {
      expect(categorias(op(PLAN, '09:30'), p)).toEqual(['franja']);
    });
    it('termina después', () => {
      expect(categorias(op(PLAN, '11:00'), p)).toEqual(['franja']);
    });
    it('día sin franjas', () => {
      expect(categorias(op(PLAN, '10:00', 'domingo'), p)).toEqual(['franja']);
    });
    it('no une dos franjas contiguas', () => {
      const dos = prefs({
        franjas: {
          sabado: [
            { desde: '10:00', hasta: '11:00' },
            { desde: '11:00', hasta: '13:00' },
          ],
          domingo: [],
        },
      });
      expect(categorias(op(PLAN, '10:30'), dos)).toEqual(['franja']);
      expect(cumple(op(PLAN, '11:00'), dos)).toEqual({ ok: true });
    });
  });

  describe('temporales duras', () => {
    it('excluir_opcion rechaza solo ese plan, día y hora', () => {
      const t: Temporal[] = [{ tipo: 'excluir_opcion', plan_id: PLAN.id, dia: 'sabado', hora: '10:00' }];
      expect(categorias(op(PLAN, '10:00'), prefs(), t)).toEqual(['temporal_excluir_opcion']);
      expect(cumple(op(PLAN, '10:30'), prefs(), t)).toEqual({ ok: true });
      expect(cumple(op(PLAN, '10:00', 'domingo'), prefs(), t)).toEqual({ ok: true });
      expect(cumple(op(EXTERIOR_BARATO, '10:00'), prefs(), t)).toEqual({ ok: true });
    });

    it('coste_max', () => {
      expect(categorias(op(PLAN), prefs(), [{ tipo: 'coste_max', euros: 7 }])).toEqual(['temporal_coste']);
      expect(cumple(op(PLAN), prefs(), [{ tipo: 'coste_max', euros: 8 }])).toEqual({ ok: true });
    });

    it('trayecto_max', () => {
      expect(categorias(op(PLAN), prefs(), [{ tipo: 'trayecto_max', minutos: 10 }])).toEqual(['temporal_trayecto']);
      expect(cumple(op(PLAN), prefs(), [{ tipo: 'trayecto_max', minutos: 20 }])).toEqual({ ok: true });
    });

    it('quitar_franja del día entero y de un tramo que parte una franja en dos', () => {
      const p = prefs({ franjas: { sabado: [{ desde: '09:00', hasta: '18:00' }], domingo: TODO_EL_DIA } });
      const dia: Temporal[] = [{ tipo: 'quitar_franja', dia: 'sabado', desde: '00:00', hasta: '23:59' }];
      expect(categorias(op(PLAN, '10:00'), p, dia)).toEqual(['temporal_franja']);
      expect(cumple(op(PLAN, '10:00', 'domingo'), p, dia)).toEqual({ ok: true });

      // Quedan 09:00-12:00 y 13:30-18:00.
      const tramo: Temporal[] = [{ tipo: 'quitar_franja', dia: 'sabado', desde: '12:00', hasta: '13:30' }];
      expect(cumple(op(PLAN, '10:30'), p, tramo)).toEqual({ ok: true }); // 10:30-12:00
      expect(categorias(op(PLAN, '11:00'), p, tramo)).toEqual(['temporal_franja']); // 11:00-12:30
      expect(categorias(op(PLAN, '13:00'), p, tramo)).toEqual(['temporal_franja']); // 13:00-14:30
      expect(cumple(op(PLAN, '13:30'), p, tramo)).toEqual({ ok: true }); // 13:30-15:00
    });

    it('fuera de franja original da franja, no temporal_franja', () => {
      const p = prefs({ franjas: { sabado: [{ desde: '09:00', hasta: '11:00' }], domingo: [] } });
      const t: Temporal[] = [{ tipo: 'quitar_franja', dia: 'sabado', desde: '09:00', hasta: '10:00' }];
      expect(categorias(op(PLAN, '15:00'), p, t)).toEqual(['franja']);
    });

    it('excluir_tipo', () => {
      expect(categorias(op(PLAN), prefs(), [{ tipo: 'excluir_tipo', tipo_plan: 'museo' }])).toEqual(['temporal_tipo']);
      expect(cumple(op(PLAN), prefs(), [{ tipo: 'excluir_tipo', tipo_plan: 'cine' }])).toEqual({ ok: true });
    });
  });

  it('una opción que viola dos cosas devuelve ambas, en orden estable', () => {
    const r = cumple(op(INTERIOR_CARO), prefs({ lineas_rojas: [{ tipo: 'ambiente_obligatorio', ambiente: 'exterior' }] }), [
      { tipo: 'trayecto_max', minutos: 10 },
    ]);
    expect(r.ok ? [] : r.violaciones.map((v) => v.categoria)).toEqual(['ambiente_obligatorio', 'temporal_trayecto']);
  });

  it('energia_delta y la energía de las preferencias no filtran', () => {
    for (const o of generarOpciones(CATALOGO_PRUEBA, '2026-12-05')) {
      const base = cumple(o, prefs());
      for (const energia of [1, 2, 3])
        for (const delta of [-1, 1] as const)
          expect(cumple(o, prefs({ energia }), [{ tipo: 'energia_delta', delta }])).toEqual(base);
    }
  });

  it('no muta sus argumentos', () => {
    const o = op(PLAN, '11:00');
    const p = prefs({
      presupuesto_max: 1,
      franjas: { sabado: [{ desde: '09:00', hasta: '18:00' }], domingo: [] },
      lineas_rojas: [{ tipo: 'coste_max', euros: 1 }],
    });
    const t: Temporal[] = [
      { tipo: 'quitar_franja', dia: 'sabado', desde: '12:00', hasta: '13:00' },
      { tipo: 'excluir_tipo', tipo_plan: 'museo' },
    ];
    const antes = structuredClone({ o, p, t });
    cumple(o, p, t);
    expect({ o, p, t }).toEqual(antes);
  });

  it('las categorías exportadas cubren las 12', () => {
    expect(CATEGORIAS).toHaveLength(12);
  });
});

// --- Propiedad: comprobación independiente de cada regla ---------------------------------------------------

function cabe(ini: number, fin: number, franjas: Franja[]): boolean {
  return franjas.some((f) => aMinutos(f.desde) <= ini && fin <= aMinutos(f.hasta));
}

function cumpleAMano(o: Opcion, p: Preferencias, t: Temporal[]): boolean {
  const { plan } = o;
  const ini = aMinutos(o.inicio);
  const fin = ini + plan.duracion_min;
  for (const l of p.lineas_rojas) {
    if (l.tipo === 'distancia_max' && plan.trayecto_min > l.minutos) return false;
    if (l.tipo === 'sin_coche' && plan.requiere_coche) return false;
    if (l.tipo === 'tipos_excluidos' && l.tipos.includes(plan.tipo)) return false;
    if (l.tipo === 'coste_max' && plan.coste_pp > l.euros) return false;
    if (l.tipo === 'ambiente_obligatorio' && plan.ambiente !== l.ambiente) return false;
  }
  if (plan.coste_pp > p.presupuesto_max) return false;
  if (!cabe(ini, fin, p.franjas[o.dia])) return false;
  for (const x of t) {
    if (x.tipo === 'excluir_opcion' && x.plan_id === plan.id && x.dia === o.dia && x.hora === o.inicio) return false;
    if (x.tipo === 'coste_max' && plan.coste_pp > x.euros) return false;
    if (x.tipo === 'trayecto_max' && plan.trayecto_min > x.minutos) return false;
    if (x.tipo === 'excluir_tipo' && plan.tipo === x.tipo_plan) return false;
    // El tramo quitado [desde, hasta) no puede solaparse con la opción.
    if (x.tipo === 'quitar_franja' && x.dia === o.dia && ini < aMinutos(x.hasta) && aMinutos(x.desde) < fin) return false;
  }
  return true;
}

describe('propiedad: ok: true implica que cada regla se cumple', () => {
  const opciones = ['2026-01-03', '2026-07-04', '2026-12-05'].flatMap((s) => generarOpciones(CATALOGO_PRUEBA, s));
  const vistos = { ok: 0, ko: 0 };
  const elige = <T>(r: () => number, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)]!;
  const hora = (r: () => number) => `${String(8 + Math.floor(r() * 14)).padStart(2, '0')}:${elige(r, ['00', '30'])}`;
  const franja = (r: () => number): Franja => {
    const a = hora(r);
    const b = hora(r);
    return a < b ? { desde: a, hasta: b } : { desde: '08:00', hasta: '22:00' };
  };

  it.each(Array.from({ length: 200 }, (_, i) => i + 1))('semilla %i', (semilla) => {
    const r = mulberry32(semilla);
    const lineas: LineaRoja[] = [];
    if (r() < 0.4) lineas.push({ tipo: 'distancia_max', minutos: elige(r, [10, 20, 30, 45]) });
    if (r() < 0.4) lineas.push({ tipo: 'sin_coche' });
    if (r() < 0.4) lineas.push({ tipo: 'tipos_excluidos', tipos: [elige(r, ['museo', 'paseo', 'juegos', 'mercadillo'])] });
    if (r() < 0.4) lineas.push({ tipo: 'coste_max', euros: elige(r, [0, 3, 8, 20]) });
    if (r() < 0.4) lineas.push({ tipo: 'ambiente_obligatorio', ambiente: elige(r, ['interior', 'exterior'] as const) });
    const p = prefs({
      presupuesto_max: elige(r, [0, 5, 10, 30]),
      energia: elige(r, [1, 2, 3]),
      franjas: { sabado: r() < 0.8 ? [franja(r), franja(r)] : [], domingo: r() < 0.8 ? [franja(r)] : [] },
      lineas_rojas: lineas,
    });
    const t: Temporal[] = [];
    const muestra = elige(r, opciones);
    if (r() < 0.5) t.push({ tipo: 'excluir_opcion', plan_id: muestra.plan.id, dia: muestra.dia, hora: muestra.inicio });
    if (r() < 0.3) t.push({ tipo: 'coste_max', euros: elige(r, [2, 7, 24]) });
    if (r() < 0.3) t.push({ tipo: 'trayecto_max', minutos: elige(r, [10, 25, 35]) });
    if (r() < 0.3) t.push({ tipo: 'excluir_tipo', tipo_plan: elige(r, ['museo', 'paseo', 'juegos']) });
    if (r() < 0.4) {
      const f = franja(r);
      t.push({ tipo: 'quitar_franja', dia: elige(r, ['sabado', 'domingo'] as const), ...f });
    }
    if (r() < 0.3) t.push({ tipo: 'energia_delta', delta: elige(r, [-1, 1] as const) });

    for (const o of opciones) {
      const res = cumple(o, p, t);
      expect(res.ok, `${o.plan.id} ${o.dia} ${o.inicio}`).toBe(cumpleAMano(o, p, t));
      if (!res.ok) expect(res.violaciones.length).toBeGreaterThan(0);
      vistos[res.ok ? 'ok' : 'ko']++;
    }
  });

  it('el barrido produce opciones aceptadas y rechazadas', () => {
    expect(vistos.ok).toBeGreaterThan(100);
    expect(vistos.ko).toBeGreaterThan(100);
  });
});
