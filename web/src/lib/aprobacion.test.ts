import { describe, expect, it } from 'vitest';
import {
  MOTIVOS,
  borrarEnlaces,
  claveEnlaces,
  contador,
  fraseFalta,
  guardarEnlaces,
  leerEnlaces,
  textoTemporal,
  validarVoto,
} from './aprobacion.js';

/** Storage falso en memoria. */
function almacen(): Storage {
  const m = new Map<string, string>();
  return {
    get length() {
      return m.size;
    },
    clear: () => m.clear(),
    getItem: (k) => m.get(k) ?? null,
    key: (i) => [...m.keys()][i] ?? null,
    removeItem: (k) => void m.delete(k),
    setItem: (k, v) => void m.set(k, String(v)),
  };
}

describe('motivos', () => {
  it('valores de la API con su etiqueta literal del mockup', () => {
    expect(MOTIVOS).toEqual([
      { valor: 'muy_caro', etiqueta: 'Es muy caro' },
      { valor: 'lejos', etiqueta: 'Me pilla lejos' },
      { valor: 'no_puedo_dia_hora', etiqueta: 'Ese día u hora no puedo' },
      { valor: 'tipo_plan', etiqueta: 'No me apetece ese tipo de plan' },
      { valor: 'demasiado_movido', etiqueta: 'Demasiado movido' },
      { valor: 'demasiado_tranquilo', etiqueta: 'Demasiado tranquilo' },
      { valor: 'otro', etiqueta: 'Otro motivo' },
    ]);
  });
});

describe('validarVoto', () => {
  it('«no» sin motivos: «Marca al menos un motivo.»', () => {
    expect(validarVoto('no', [], null)).toBe('Marca al menos un motivo.');
    expect(validarVoto('no', ['muy_caro'], null)).toBeNull();
    expect(validarVoto('si', [], null)).toBeNull();
  });

  it('comentario de 141 caracteres no vale; 140 emojis sí (se cuentan caracteres, no unidades UTF-16)', () => {
    expect(validarVoto('no', ['otro'], 'a'.repeat(141))).toBe('El comentario no puede pasar de 140 caracteres.');
    expect(validarVoto('no', ['otro'], 'a'.repeat(140))).toBeNull();
    expect(validarVoto('no', ['otro'], '😀'.repeat(140))).toBeNull();
  });
});

describe('textos', () => {
  it('contador', () => {
    expect(contador('Con 10 € llego.')).toBe('15 de 140 caracteres');
    expect(contador('')).toBe('0 de 140 caracteres');
    expect(contador('😀😀')).toBe('2 de 140 caracteres');
  });

  it('textoTemporal', () => {
    expect(textoTemporal({ tipo: 'coste_max', euros: 14 })).toBe('Hoy: máx. 14 €');
    expect(textoTemporal({ tipo: 'coste_max', euros: 12.5 })).toBe('Hoy: máx. 12,5 €');
    expect(textoTemporal({ tipo: 'trayecto_max', minutos: 25 })).toBe('Hoy: trayecto máx. 25 min');
    expect(textoTemporal({ tipo: 'quitar_franja', dia: 'sabado', desde: '13:00', hasta: '17:30' })).toBe('Hoy: sin 13:00 a 17:30');
    expect(textoTemporal({ tipo: 'excluir_tipo', tipo_plan: 'museo' })).toBe('Hoy: sin museo');
    expect(textoTemporal({ tipo: 'energia_delta', delta: -1 })).toBe('Hoy: plan más tranquilo');
    expect(textoTemporal({ tipo: 'energia_delta', delta: 1 })).toBe('Hoy: plan más movido');
    expect(textoTemporal({ tipo: 'excluir_opcion', plan_id: 'prado', dia: 'sabado', hora: '11:00' })).toBe('Hoy: sin ese plan');
  });

  it('fraseFalta: quién ya ha dicho que le vale', () => {
    const q = {
      votos: [
        { agente_id: 'lucia', decision: 'si' as const },
        { agente_id: 'dani', decision: 'si' as const },
      ],
      participantes: [
        { agente_id: 'lucia', nombre: 'Lucía', orden: 0 },
        { agente_id: 'marcos', nombre: 'Marcos', orden: 1 },
        { agente_id: 'dani', nombre: 'Dani', orden: 2 },
      ],
    };
    expect(fraseFalta(q, 'marcos', 'sabado')).toBe('Lucía y Dani ya han dicho que les vale. Falta tu voto para cerrar el sábado.');
    expect(fraseFalta({ ...q, votos: [q.votos[0]!] }, 'marcos', 'domingo')).toBe('Lucía ya ha dicho que le vale. Falta tu voto para cerrar el domingo.');
    expect(fraseFalta({ ...q, votos: [] }, 'marcos', 'sabado')).toBe('Falta tu voto para cerrar el plan.');
    expect(fraseFalta(null, 'marcos', 'sabado')).toBe('Falta tu voto para cerrar el plan.');
  });
});

describe('enlaces en sessionStorage', () => {
  const enlaces = [{ agente_id: 'marcos', nombre: 'Marcos', url: 'http://localhost:3000/aprobar/q1#t=xyz' }];

  it('guarda, lee y borra bajo quedada:enlaces:<id>', () => {
    const s = almacen();
    expect(claveEnlaces('q1')).toBe('quedada:enlaces:q1');
    expect(leerEnlaces(s, 'q1')).toBeNull();
    guardarEnlaces(s, 'q1', enlaces);
    expect(s.getItem('quedada:enlaces:q1')).not.toBeNull();
    expect(leerEnlaces(s, 'q1')).toEqual(enlaces);
    expect(leerEnlaces(s, 'q2')).toBeNull();
    borrarEnlaces(s, 'q1');
    expect(leerEnlaces(s, 'q1')).toBeNull();
  });

  it('lo guardado corrupto o con otra forma se ignora', () => {
    const s = almacen();
    s.setItem(claveEnlaces('q1'), '{no es json');
    expect(leerEnlaces(s, 'q1')).toBeNull();
    s.setItem(claveEnlaces('q1'), JSON.stringify([{ agente_id: 1 }]));
    expect(leerEnlaces(s, 'q1')).toBeNull();
  });

  it('un Storage que lanza (modo privado) no rompe', () => {
    const roto = { ...almacen(), getItem: () => { throw new Error('x'); }, setItem: () => { throw new Error('x'); }, removeItem: () => { throw new Error('x'); } } as Storage;
    expect(leerEnlaces(roto, 'q1')).toBeNull();
    expect(() => guardarEnlaces(roto, 'q1', enlaces)).not.toThrow();
    expect(() => borrarEnlaces(roto, 'q1')).not.toThrow();
  });
});
