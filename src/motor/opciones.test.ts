import { describe, expect, it } from 'vitest';
import { findeDesdeSabado } from './calendario.js';
import { CATALOGO_PRUEBA, planDePrueba } from './fixtures.js';
import { aMinutos, deMinutos, generarOpciones } from './opciones.js';

const SABADO = '2026-12-05';

const horas = (ops: ReturnType<typeof generarOpciones>, dia: 'sabado' | 'domingo' = 'sabado') =>
  ops.filter((o) => o.dia === dia).map((o) => o.inicio);

describe('aMinutos / deMinutos', () => {
  it('convierten ida y vuelta', () => {
    expect(aMinutos('00:00')).toBe(0);
    expect(aMinutos('10:30')).toBe(630);
    expect(aMinutos('23:59')).toBe(1439);
    expect(deMinutos(630)).toBe('10:30');
    expect(deMinutos(65)).toBe('01:05');
  });
});

describe('generarOpciones', () => {
  it('franja 10:00-12:00 con 60 min da 10:00, 10:30 y 11:00', () => {
    const plan = planDePrueba({ duracion_min: 60, horario: { sabado: [{ desde: '10:00', hasta: '12:00' }], domingo: [] } });
    const ops = generarOpciones([plan], SABADO);
    expect(horas(ops)).toEqual(['10:00', '10:30', '11:00']);
    expect(ops.every((o) => o.fecha === SABADO && o.plan === plan)).toBe(true);
  });

  it('duración mayor que la franja no genera nada', () => {
    const plan = planDePrueba({ duracion_min: 180, horario: { sabado: [{ desde: '10:00', hasta: '12:00' }], domingo: [] } });
    expect(generarOpciones([plan], SABADO)).toEqual([]);
  });

  it('dos franjas generan las de ambas; el domingo lleva su fecha', () => {
    const plan = planDePrueba({
      duracion_min: 60,
      horario: {
        sabado: [
          { desde: '10:00', hasta: '11:00' },
          { desde: '17:00', hasta: '18:30' },
        ],
        domingo: [{ desde: '12:00', hasta: '13:00' }],
      },
    });
    const ops = generarOpciones([plan], SABADO);
    expect(horas(ops)).toEqual(['10:00', '17:00', '17:30']);
    expect(horas(ops, 'domingo')).toEqual(['12:00']);
    expect(ops.find((o) => o.dia === 'domingo')!.fecha).toBe('2026-12-06');
  });

  it('franjas solapadas no duplican horas', () => {
    const plan = planDePrueba({
      duracion_min: 60,
      horario: {
        sabado: [
          { desde: '10:00', hasta: '12:00' },
          { desde: '10:30', hasta: '12:30' },
        ],
        domingo: [],
      },
    });
    expect(horas(generarOpciones([plan], SABADO))).toEqual(['10:00', '10:30', '11:00', '11:30']);
  });

  it('inicio alineado a la media hora siguiente si la franja empieza a deshora', () => {
    const plan = planDePrueba({ duracion_min: 30, horario: { sabado: [{ desde: '10:10', hasta: '11:10' }], domingo: [] } });
    expect(horas(generarOpciones([plan], SABADO))).toEqual(['10:30']);
  });

  it('un plan fuera de temporada ese mes no genera opciones', () => {
    const plan = planDePrueba({ temporada: [6, 7, 8] });
    expect(generarOpciones([plan], SABADO)).toEqual([]);
  });

  it('temporada [11] en el fin de semana 31 oct.-1 nov. solo genera el domingo', () => {
    const plan = planDePrueba({ temporada: [11] });
    const ops = generarOpciones([plan], '2026-10-31');
    expect(ops.length).toBeGreaterThan(0);
    expect(ops.every((o) => o.dia === 'domingo' && o.fecha === '2026-11-01')).toBe(true);
  });

  it('lanza si la fecha no es sábado', () => {
    expect(() => generarOpciones(CATALOGO_PRUEBA, '2026-12-06')).toThrow();
  });

  it('ninguna opción del catálogo de prueba cae fuera del horario ni de la temporada de su plan', () => {
    for (const sabado of ['2026-01-03', '2026-07-04', '2026-10-31', SABADO]) {
      const fechas = findeDesdeSabado(sabado);
      for (const o of generarOpciones(CATALOGO_PRUEBA, sabado)) {
        expect(o.fecha).toBe(fechas[o.dia]);
        const ini = aMinutos(o.inicio);
        const fin = ini + o.plan.duracion_min;
        expect(o.plan.horario[o.dia].some((f) => aMinutos(f.desde) <= ini && fin <= aMinutos(f.hasta))).toBe(true);
        expect(o.plan.temporada).toContain(Number(o.fecha.slice(5, 7)));
      }
    }
  });

  it('orden estable (plan.id, sábado antes que domingo, hora) y sin duplicados', () => {
    const desordenado = [...CATALOGO_PRUEBA].reverse();
    const ops = generarOpciones(desordenado, SABADO);
    expect(ops.length).toBeGreaterThan(0);
    const clave = (o: (typeof ops)[number]) => `${o.plan.id}|${o.dia === 'sabado' ? 0 : 1}|${o.inicio}`;
    const claves = ops.map(clave);
    expect(claves).toEqual([...claves].sort());
    expect(new Set(claves).size).toBe(claves.length);
    expect(generarOpciones(CATALOGO_PRUEBA, SABADO).map(clave)).toEqual(claves);
  });
});
