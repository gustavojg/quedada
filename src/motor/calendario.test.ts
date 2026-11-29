import { describe, expect, it } from 'vitest';
import { diaDelMes, enTemporada, fechaMadrid, findeDesdeSabado, proximosFines, sabadoPermitido } from './calendario.js';

describe('findeDesdeSabado', () => {
  it('calcula el domingo siguiente', () => {
    expect(findeDesdeSabado('2026-12-05')).toEqual({ sabado: '2026-12-05', domingo: '2026-12-06' });
  });

  it('cruza de mes y de año', () => {
    expect(findeDesdeSabado('2026-10-31').domingo).toBe('2026-11-01');
    expect(findeDesdeSabado('2022-12-31').domingo).toBe('2023-01-01');
  });

  it('cambio de hora de octubre (25-oct-2026) no afecta', () => {
    expect(findeDesdeSabado('2026-10-24').domingo).toBe('2026-10-25');
    expect(findeDesdeSabado('2026-03-28').domingo).toBe('2026-03-29');
  });

  it('lanza si no es sábado o no es fecha válida', () => {
    expect(() => findeDesdeSabado('2026-12-06')).toThrow(/sábado/);
    expect(() => findeDesdeSabado('2026-02-30')).toThrow();
    expect(() => findeDesdeSabado('ayer')).toThrow();
  });
});

describe('diaDelMes y enTemporada', () => {
  it('diaDelMes da el día civil', () => {
    expect(diaDelMes('2026-11-01')).toBe(1);
    expect(diaDelMes('2026-10-31')).toBe(31);
  });

  it('usa el mes de cada día del fin de semana', () => {
    const plan = { temporada: [11] };
    const { sabado, domingo } = findeDesdeSabado('2026-10-31');
    expect(enTemporada(plan, sabado)).toBe(false);
    expect(enTemporada(plan, domingo)).toBe(true);
  });
});

describe('fechaMadrid', () => {
  it('pasa de medianoche en Madrid (UTC+1 en invierno)', () => {
    expect(fechaMadrid(new Date('2026-11-28T23:30:00Z'))).toBe('2026-11-29');
    expect(fechaMadrid(new Date('2026-11-28T22:30:00Z'))).toBe('2026-11-28');
  });

  it('en verano Madrid es UTC+2', () => {
    expect(fechaMadrid(new Date('2026-07-10T22:30:00Z'))).toBe('2026-07-11');
  });
});

describe('proximosFines', () => {
  it('desde un domingo da los 4 sábados siguientes', () => {
    expect(proximosFines(new Date('2026-11-29T10:00:00Z'))).toEqual([
      '2026-12-05',
      '2026-12-12',
      '2026-12-19',
      '2026-12-26',
    ]);
  });

  it('incluye hoy si es sábado en Madrid', () => {
    expect(proximosFines(new Date('2026-12-05T10:00:00Z'), 2)).toEqual(['2026-12-05', '2026-12-12']);
    // 23:30Z del viernes 4 ya es sábado 5 en Madrid.
    expect(proximosFines(new Date('2026-12-04T23:30:00Z'), 1)).toEqual(['2026-12-05']);
  });
});

describe('sabadoPermitido', () => {
  const ahora = new Date('2026-11-29T10:00:00Z');

  it('acepta un sábado próximo y uno a 8 semanas', () => {
    expect(sabadoPermitido('2026-12-05', ahora)).toBe(true);
    expect(sabadoPermitido('2027-01-23', ahora)).toBe(true); // 55 días
  });

  it('acepta hoy si es sábado', () => {
    expect(sabadoPermitido('2026-12-05', new Date('2026-12-05T20:00:00Z'))).toBe(true);
  });

  it('rechaza pasado, no sábado y 9 semanas', () => {
    expect(sabadoPermitido('2026-11-28', ahora)).toBe(false);
    expect(sabadoPermitido('2026-12-06', ahora)).toBe(false);
    expect(sabadoPermitido('2027-01-30', ahora)).toBe(false); // 62 días
    expect(sabadoPermitido('basura', ahora)).toBe(false);
  });

  it('el límite son 56 días exactos', () => {
    const sabado = new Date('2026-11-28T10:00:00Z'); // sábado
    expect(sabadoPermitido('2027-01-23', sabado)).toBe(true); // +56
    expect(sabadoPermitido('2027-01-30', sabado)).toBe(false); // +63
  });
});
