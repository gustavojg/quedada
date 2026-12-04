import { describe, expect, it } from 'vitest';
import { MOTIVOS } from './aprobacion.js';
import { aplicar, cuando, cuanto, estadoInicial, ETIQUETAS_MOTIVO, fechaLarga, nombrePlan, type EstadoMesa, type PlanFinal } from './mesa-estado.js';
import type { EventoMesa } from './sse.js';

let seq = 0;
const ev = (tipo: EventoMesa['tipo'], ronda: number, payload: unknown, agente_id: string | null = null): EventoMesa => ({
  seq: ++seq,
  tipo,
  ronda,
  version_plan: 0,
  agente_id,
  payload,
  creado_el: `2026-01-01T10:00:${String(seq).padStart(2, '0')}Z`,
});

const opcion = (plan_id: string, coste_pp = 10) => ({
  plan_id,
  dia: 'sabado' as const,
  hora_inicio: '11:00',
  duracion_min: 180,
  coste_pp,
  zona: 'Centro',
});

const plan = (motivo: 'acuerdo' | 'votacion'): PlanFinal => ({
  plan_id: 'prado',
  dia: 'sabado',
  fecha: '2026-01-03',
  hora_inicio: '11:00',
  duracion_min: 180,
  coste_pp: 15,
  zona: 'Centro',
  nombre: 'Museo del Prado',
  como_llegar: 'Metro L1, Atocha',
  url_oficial: 'https://www.museodelprado.es',
  en_casa: false,
  plan_tipo: false,
  revisado_el: '2026-11-20',
  motivo,
  propuesta_id: 'p1',
  ...(motivo === 'votacion' ? { etiqueta: 'Elegido por votación', explicacion: 'Gana la de mejor nota mínima: 6/10.' } : {}),
});

/** Dos rondas: Lucía propone p1, Marcos contraoferta p2 y veta p1; en la 2, Lucía puntúa p2 y Marcos acepta p2. */
function negociacion(): EventoMesa[] {
  seq = 0;
  return [
    ev('moderador', 1, { texto: 'Ronda 1. Cada uno trae su propuesta.' }),
    ev('agente', 1, { nombre: 'Lucía', voz: '¡El Prado!', opcion: opcion('prado', 15), propuesta_id: 'p1', puntuaciones: [], decision: { tipo: 'contraoferta' } }, 'lucia'),
    ev(
      'agente',
      1,
      {
        nombre: 'Marcos',
        voz: 'Mejor juegos en casa.',
        opcion: opcion('juegos', 0),
        propuesta_id: 'p2',
        puntuaciones: [{ propuesta_id: 'p1', puntos: 4, motivo: 'lejos' }],
        decision: { tipo: 'contraoferta' },
      },
      'marcos',
    ),
    ev('moderador', 2, { texto: 'Ronda 2 de 6.' }),
    ev(
      'agente',
      2,
      { nombre: 'Lucía', voz: 'Vale, juegos.', puntuaciones: [{ propuesta_id: 'p2', puntos: 7, motivo: 'barato' }], decision: { tipo: 'acepta', propuesta_id: 'p2' } },
      'lucia',
    ),
    ev(
      'agente',
      2,
      { nombre: 'Marcos', voz: 'Fuera el Prado.', puntuaciones: [{ propuesta_id: 'p1', veto: 'horario', motivo: 'madrugar' }], decision: { tipo: 'acepta', propuesta_id: 'p2' } },
      'marcos',
    ),
  ];
}

const reducir = (evs: EventoMesa[], base: EstadoMesa = estadoInicial(6)) => evs.reduce(aplicar, base);

describe('aplicar (reducer de la mesa)', () => {
  it('construye el hilo con rótulos y burbujas en orden', () => {
    const e = reducir(negociacion());
    expect(e.hilo.map((h) => h.tipo)).toEqual(['moderador', 'agente', 'agente', 'moderador', 'agente', 'agente']);
    const primero = e.hilo[0]!;
    expect(primero).toMatchObject({ tipo: 'moderador', texto: 'Ronda 1. Cada uno trae su propuesta.', variante: 'ronda' });
    expect(e.hilo[1]).toMatchObject({ tipo: 'agente', agente_id: 'lucia', nombre: 'Lucía', voz: '¡El Prado!' });
    expect(e.hilo[1]).toMatchObject({ propuesta: { id: 'p1', opcion: { plan_id: 'prado' } } });
    expect(e.ronda).toBe(2);
    expect(e.maxRondas).toBe(6);
    expect(e.ultimoSeq).toBe(6);
  });

  it('lleva las propuestas con la puntuación de cada agente y los vetos', () => {
    const e = reducir(negociacion());
    const p1 = e.propuestas.find((p) => p.id === 'p1')!;
    const p2 = e.propuestas.find((p) => p.id === 'p2')!;
    expect(p1).toMatchObject({ autores: ['lucia'], viva: false });
    expect(p1.puntuaciones.marcos).toEqual({ veto: 'horario', motivo: 'madrugar' });
    expect(p2).toMatchObject({ autores: ['marcos'], viva: true, puntuaciones: { lucia: 7 } });
    expect(e.propuestas.filter((p) => p.viva).map((p) => p.id)).toEqual(['p2']);
  });

  it('antes del veto, la puntuación de Marcos a p1 cuenta', () => {
    const e = reducir(negociacion().slice(0, 3));
    expect(e.propuestas.find((p) => p.id === 'p1')!.puntuaciones).toEqual({ marcos: 4 });
    expect(e.ronda).toBe(1);
  });

  it('acaba en plan_final por acuerdo: plan, rótulo de acuerdo y cierre', () => {
    const evs = negociacion();
    evs.push(ev('plan_final', 2, plan('acuerdo')));
    evs.push(ev('cierre', 2, { estado: 'esperando_aprobaciones', motivo: 'acuerdo' }));
    const e = reducir(evs);
    expect(e.plan).toMatchObject({ nombre: 'Museo del Prado', motivo: 'acuerdo' });
    expect(e.hilo.at(-1)).toMatchObject({ tipo: 'moderador', variante: 'acuerdo', texto: 'Acuerdo en la ronda 2.' });
    expect(e.cierre).toEqual({ estado: 'esperando_aprobaciones', motivo: 'acuerdo' });
    expect(e.sinPlan).toBeNull();
  });

  it('acaba en plan_final por votación: rótulo de votación con la explicación', () => {
    const evs = negociacion();
    evs.push(ev('plan_final', 6, plan('votacion')));
    evs.push(ev('cierre', 6, { estado: 'esperando_aprobaciones', motivo: 'votacion' }));
    const e = reducir(evs);
    expect(e.plan).toMatchObject({ motivo: 'votacion', explicacion: 'Gana la de mejor nota mínima: 6/10.' });
    expect(e.hilo.at(-1)).toMatchObject({ tipo: 'moderador', variante: 'votacion', texto: 'Elegido por votación.' });
    expect(e.ronda).toBe(6);
  });

  it('acaba sin plan: moderador con choques', () => {
    seq = 0;
    const evs = [
      ev('moderador', 0, {
        texto: 'No hay ningún plan que cumpla las líneas rojas de todos',
        resumen: 'Ana: coste máximo 0 € · Dani: solo exterior',
        choques: [{ a: 'Ana', b: 'Dani' }],
      }),
      ev('cierre', 0, { estado: 'sin_acuerdo', motivo: 'sin_plan' }),
    ];
    const e = reducir(evs);
    expect(e.sinPlan).toEqual({
      texto: 'No hay ningún plan que cumpla las líneas rojas de todos',
      resumen: 'Ana: coste máximo 0 € · Dani: solo exterior',
      choques: [{ a: 'Ana', b: 'Dani' }],
    });
    expect(e.plan).toBeNull();
    expect(e.hilo).toEqual([]);
    expect(e.cierre).toEqual({ estado: 'sin_acuerdo', motivo: 'sin_plan' });
    expect(e.ronda).toBe(0);
  });

  it('«X no responde» es un rótulo de aviso', () => {
    seq = 0;
    const e = reducir([ev('moderador', 1, { texto: 'Ronda 1. Cada uno trae su propuesta.' }), ev('moderador', 1, { texto: 'Marcos no responde' }, 'marcos')]);
    expect(e.hilo.at(-1)).toMatchObject({ variante: 'aviso', texto: 'Marcos no responde' });
  });

  it('una propuesta descartada por el moderador deja de estar viva', () => {
    const evs = negociacion().slice(0, 3);
    evs.push(ev('descartado', 1, { motivo: 'max_propuestas', propuesta_id: 'p2' }));
    const e = reducir(evs);
    expect(e.propuestas.find((p) => p.id === 'p2')!.viva).toBe(false);
  });

  it('ignora eventos repetidos (seq ya aplicado) y es puro', () => {
    const evs = negociacion();
    const base = estadoInicial(6);
    const una = reducir(evs, base);
    const dos = reducir([...evs, ...evs], base);
    expect(dos).toEqual(una);
    expect(base.hilo).toEqual([]);
  });

  it('el estado nunca guarda preferencias aunque el payload las traiga', () => {
    seq = 0;
    const e = reducir([
      ev('agente', 1, { nombre: 'Lucía', voz: 'Hola', puntuaciones: [], decision: { tipo: 'rechaza' }, preferencias: { presupuesto_max: 30 } }, 'lucia'),
    ]);
    expect(JSON.stringify(e)).not.toContain('presupuesto');
  });
});

describe('aprobación en el reducer', () => {
  const fin = () => {
    const evs = negociacion();
    evs.push(ev('plan_final', 2, plan('acuerdo')));
    evs.push(ev('cierre', 2, { estado: 'esperando_aprobaciones', motivo: 'acuerdo' }));
    return evs;
  };

  it('estadoInicial acepta votos y reaperturas del GET', () => {
    expect(estadoInicial(6)).toMatchObject({ votos: {}, reaperturas: 0 });
    const e = estadoInicial(6, { votos: [{ agente_id: 'lucia', decision: 'si' }], reaperturas: 1 });
    expect(e).toMatchObject({ votos: { lucia: 'si' }, reaperturas: 1 });
  });

  it('`voto` marca el voto del agente y repetir el seq no lo duplica ni lo cambia', () => {
    const evs = fin();
    const voto = ev('voto', 0, { decision: 'si' }, 'lucia');
    const e = reducir([...evs, voto]);
    expect(e.votos).toEqual({ lucia: 'si' });
    const repetido = aplicar(e, { ...voto, payload: { decision: 'no' } });
    expect(repetido).toBe(e);
    const otro = aplicar(e, ev('voto', 0, { decision: 'no' }, 'marcos'));
    expect(otro.votos).toEqual({ lucia: 'si', marcos: 'no' });
  });

  it('un `voto` sin agente o con una decisión desconocida se ignora', () => {
    const e = reducir([...fin(), ev('voto', 0, { decision: 'si' }), ev('voto', 0, { decision: 'quizá' }, 'dani')]);
    expect(e.votos).toEqual({});
  });

  it('`reapertura` vacía los votos, fija reaperturas y retira el plan; deja el rechazo con sus motivos en el hilo', () => {
    const antes = reducir([...fin(), ev('voto', 0, { decision: 'si' }, 'lucia'), ev('voto', 0, { decision: 'no' }, 'marcos')]);
    // Payload real de src/quedadas/aprobacion.ts: `{ reaperturas, motivos }`, con agente_id = quien rechaza.
    const e = aplicar(antes, ev('reapertura', 0, { reaperturas: 1, motivos: ['muy_caro', 'lejos'] }, 'marcos'));
    expect(e.votos).toEqual({});
    expect(e.reaperturas).toBe(1);
    expect(e.plan).toBeNull();
    expect(e.cierre).toBeNull();
    // El hilo anterior se conserva y se le suma el rótulo del rechazo, con el nombre y los motivos en texto.
    expect(e.hilo.slice(0, antes.hilo.length)).toEqual(antes.hilo);
    expect(e.hilo).toHaveLength(antes.hilo.length + 1);
    expect(e.hilo.at(-1)).toEqual({ tipo: 'moderador', seq: e.ultimoSeq, texto: 'Marcos dice «No me vale»: es muy caro y me pilla lejos.', variante: 'aviso' });
    // Solo la etiqueta: el valor crudo del motivo no se guarda.
    expect(JSON.stringify(e)).not.toContain('muy_caro');
  });

  it('las etiquetas del rótulo de rechazo son las de MOTIVOS (aprobacion.ts), en minúscula', () => {
    expect(ETIQUETAS_MOTIVO).toEqual(Object.fromEntries(MOTIVOS.map((m) => [m.valor, m.etiqueta[0]!.toLowerCase() + m.etiqueta.slice(1)])));
  });

  it('`reapertura`: un motivo desconocido no se copia y, sin motivos conocidos, el rótulo va sin ellos', () => {
    const e = reducir([...fin(), ev('reapertura', 0, { reaperturas: 1, motivos: ['<script>', 'otro'] }, 'lucia')]);
    expect(e.hilo.at(-1)).toMatchObject({ texto: 'Lucía dice «No me vale»: otro motivo.', variante: 'aviso' });
    const sin = reducir([...fin(), ev('reapertura', 0, { reaperturas: 1, motivos: ['<script>'] }, 'dani')]);
    // Dani no habló en el hilo: se usa su id, nunca un nombre inventado.
    expect(sin.hilo.at(-1)).toMatchObject({ texto: 'dani dice «No me vale».', variante: 'aviso' });
    expect(JSON.stringify(sin)).not.toContain('<script>');
    // Sin quién rechazó no hay rótulo (no se inventa el nombre).
    const anon = reducir([...fin(), ev('reapertura', 0, { reaperturas: 1, motivos: ['lejos'] })]);
    expect(anon.hilo.at(-1)).not.toMatchObject({ variante: 'aviso' });
  });

  it('`cierre` aprobada conserva los votos', () => {
    const e = reducir([
      ...fin(),
      ev('voto', 0, { decision: 'si' }, 'lucia'),
      ev('voto', 0, { decision: 'si' }, 'marcos'),
      ev('cierre', 0, { estado: 'aprobada', motivo: 'acuerdo' }),
    ]);
    expect(e.cierre).toEqual({ estado: 'aprobada', motivo: 'acuerdo' });
    expect(e.votos).toEqual({ lucia: 'si', marcos: 'si' });
    expect(e.plan).not.toBeNull();
  });

  it('el estado nunca guarda tokens ni comentarios aunque el payload los traiga', () => {
    const token = 'tok_SECRETO-123';
    const comentario = 'Con 10 € llego, pero no me lo digas';
    const e = reducir([
      ...fin(),
      ev('voto', 0, { decision: 'no', token, comentario, motivos: ['otro'] }, 'marcos'),
      ev('reapertura', 0, { reaperturas: 1, motivos: ['otro'], token, comentario }, 'marcos'),
    ]);
    const s = JSON.stringify(e);
    expect(s).not.toContain(token);
    expect(s).not.toContain(comentario);
    expect(s).not.toContain('#t=');
  });
});

describe('textos de la mesa', () => {
  it('nombrePlan, cuando, cuanto y fechaLarga', () => {
    expect(nombrePlan('museo-del-prado')).toBe('Museo del prado');
    expect(cuando('sabado', '11:00', 180)).toBe('Sábado, 11:00 a 14:00');
    expect(cuando('domingo', '08:12', 528)).toBe('Domingo, 8:12 a 17:00');
    expect(cuando('sabado', '22:30', 120)).toBe('Sábado, 22:30 a 0:30');
    expect(cuanto(0)).toBe('Gratis');
    expect(cuanto(12.5)).toBe('12,5 € por persona');
    expect(fechaLarga('2026-11-20')).toBe('20 de noviembre de 2026');
  });
});
