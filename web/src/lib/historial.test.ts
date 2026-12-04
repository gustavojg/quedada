import { describe, expect, it } from 'vitest';
import type { EstadoQuedada, FilaHistorial } from './api.js';
import { estadoTexto, vistaFila } from './historial.js';

const plan = (motivo: 'acuerdo' | 'votacion' = 'acuerdo'): NonNullable<FilaHistorial['plan']> => ({
  nombre: 'Matadero, Madrid Río y vermú',
  dia: 'sabado',
  fecha: '2026-11-28',
  hora_inicio: '13:00',
  coste_pp: 14,
  zona: 'Matadero Madrid',
  motivo,
});

const fila = (extra: Partial<FilaHistorial> = {}): FilaHistorial => ({
  id: 'q1',
  sabado: '2026-11-28',
  estado: 'aprobada',
  motivo_cierre: 'acuerdo',
  rapida: true,
  creada_el: '2026-11-27T19:00:00.000Z',
  max_rondas: 6,
  rondas: 4,
  participantes: [
    { agente_id: 'dani', nombre: 'Dani', avatar: 'dani', color: '', orden: 2 },
    { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '', orden: 0 },
    { agente_id: 'marcos', nombre: 'Marcos', avatar: 'marcos', color: '', orden: 1 },
  ],
  plan: plan(),
  ...extra,
});

describe('estadoTexto', () => {
  it.each<[EstadoQuedada, string, string, 'ok' | 'falta']>([
    ['aprobada', 'Aprobada', 'i-check', 'ok'],
    ['negociando', 'Pendiente', 'i-reloj', 'falta'],
    ['esperando_aprobaciones', 'Pendiente', 'i-reloj', 'falta'],
    ['sin_acuerdo', 'Sin acuerdo', 'i-cerrar', 'falta'],
    ['cancelada', 'Cancelada', 'i-cerrar', 'falta'],
  ])('%s → «%s» con %s', (estado, texto, icono, tono) => {
    expect(estadoTexto(estado)).toEqual({ texto, icono, tono });
  });
});

describe('vistaFila', () => {
  it('fecha corta en es-ES («Sáb 28 nov»), título del plan, nombres y enlace a la transcripción', () => {
    const v = vistaFila(fila());
    expect(v.fecha).toBe('Sáb 28 nov');
    expect(v.fechaIso).toBe('2026-11-28');
    expect(v.titulo).toBe('Matadero, Madrid Río y vermú');
    expect(v.nombres).toBe('Lucía, Marcos y Dani');
    expect(v.participantes.map((p) => p.avatar)).toEqual(['lucia', 'marcos', 'dani']);
    expect(v.href).toBe('/historial/q1/');
    expect(v.estado).toEqual({ texto: 'Aprobada', icono: 'i-check', tono: 'ok' });
    expect(v.rondas).toEqual({ ronda: 4, maxRondas: 6, final: 'acuerdo' });
  });

  it('la fecha es la del plan (un domingo) y, sin plan, la del sábado', () => {
    expect(vistaFila(fila({ plan: { ...plan(), dia: 'domingo', fecha: '2026-11-22' } })).fecha).toBe('Dom 22 nov');
    expect(vistaFila(fila({ sabado: '2026-11-07', estado: 'sin_acuerdo', plan: null })).fecha).toBe('Sáb 7 nov');
  });

  it('dos participantes: «Lucía y Ana»', () => {
    const v = vistaFila(
      fila({
        participantes: [
          { agente_id: 'lucia', nombre: 'Lucía', avatar: 'lucia', color: '', orden: 0 },
          { agente_id: 'ana', nombre: 'Ana', avatar: 'ana', color: '', orden: 1 },
        ],
      }),
    );
    expect(v.nombres).toBe('Lucía y Ana');
  });

  it('«Sin plan» y «Cancelada» como título cuando no hay plan', () => {
    expect(vistaFila(fila({ estado: 'sin_acuerdo', plan: null })).titulo).toBe('Sin plan');
    expect(vistaFila(fila({ estado: 'negociando', plan: null, rondas: 1 })).titulo).toBe('Sin plan');
    expect(vistaFila(fila({ estado: 'cancelada', plan: null, rondas: 0 })).titulo).toBe('Cancelada');
  });

  it('`final`: acuerdo, votación, sin plan y nada mientras negocia o si se canceló', () => {
    expect(vistaFila(fila()).rondas.final).toBe('acuerdo');
    expect(vistaFila(fila({ plan: plan('votacion'), rondas: 6 })).rondas).toEqual({ ronda: 6, maxRondas: 6, final: 'votacion' });
    expect(vistaFila(fila({ estado: 'sin_acuerdo', plan: null, rondas: 6 })).rondas.final).toBe('sin_plan');
    expect(vistaFila(fila({ estado: 'negociando', plan: null, rondas: 2 })).rondas).toEqual({ ronda: 2, maxRondas: 6, final: null });
    expect(vistaFila(fila({ estado: 'cancelada', plan: null, rondas: 0 })).rondas.final).toBeNull();
  });

  it('codifica el id en el enlace', () => {
    expect(vistaFila(fila({ id: 'a b' })).href).toBe('/historial/a%20b/');
  });
});
