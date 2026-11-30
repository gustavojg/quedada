import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Interes, Personalidad, Preferencias, Tono } from '../../../src/contenido/esquemas.js';
import {
  agenteEnBlanco,
  ETIQUETA_LINEA_ROJA,
  etiquetaLineaRoja,
  INTERESES,
  resumenPreferencias,
  TIPOS_LINEA_ROJA,
  TONOS,
  validarAgente,
  type AgenteEntrada,
  type PersonalidadEntrada,
  type PreferenciasEntrada,
} from './agente.js';

// El vitest de la raíz corre desde la raíz del repo.
const DIR = 'content/personas';
const personas = readdirSync(DIR)
  .filter((f) => f.endsWith('.json'))
  .sort()
  .map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as { id: string } & AgenteEntrada);
const lucia = personas.find((p) => p.id === 'lucia')!;
const entrada = (cambios: (a: AgenteEntrada) => void = () => {}): AgenteEntrada => {
  const a = structuredClone({ personalidad: lucia.personalidad, preferencias: lucia.preferencias });
  cambios(a);
  return a;
};
const errores = (x: unknown) => {
  const r = validarAgente(x);
  return r.ok ? [] : r.errores;
};

// Los tipos de entrada son asignables a los del esquema zod del contenido (y al revés).
const _a: Personalidad = {} as PersonalidadEntrada;
const _b: Preferencias = {} as PreferenciasEntrada;
const _c: PersonalidadEntrada = {} as Personalidad;
const _d: PreferenciasEntrada = {} as Preferencias;
void [_a, _b, _c, _d];

describe('validarAgente', () => {
  it('(1) una persona de ejemplo valida', () => {
    const r = validarAgente(entrada());
    expect(r).toEqual({ ok: true, valor: entrada() });
  });

  it('(2) nombre vacío', () => {
    expect(errores(entrada((a) => (a.personalidad.nombre = '  ')))).toEqual([{ campo: 'personalidad.nombre', motivo: 'El nombre es obligatorio.' }]);
    expect(errores(entrada((a) => (a.personalidad.nombre = 'x'.repeat(41))))[0]?.campo).toBe('personalidad.nombre');
  });

  it('(3) terquedad fuera de 1-5', () => {
    for (const t of [0, 6, 2.5])
      expect(errores(entrada((a) => (a.personalidad.terquedad = t)))).toEqual([{ campo: 'personalidad.terquedad', motivo: 'La terquedad va de 1 a 5.' }]);
  });

  it('(4) presupuesto negativo', () => {
    expect(errores(entrada((a) => (a.preferencias.presupuesto_max = -1)))).toEqual([
      { campo: 'preferencias.presupuesto_max', motivo: 'El presupuesto no puede ser negativo.' },
    ]);
  });

  it('(5) franja invertida', () => {
    expect(errores(entrada((a) => (a.preferencias.franjas.sabado = [{ desde: '18:00', hasta: '10:00' }])))).toEqual([
      { campo: 'preferencias.franjas.sabado[0].hasta', motivo: 'La franja acaba antes de empezar: revisa la hora de fin.' },
    ]);
    expect(errores(entrada((a) => (a.preferencias.franjas.domingo = [{ desde: '9:00', hasta: '24:00' }]))).map((e) => e.campo)).toEqual([
      'preferencias.franjas.domingo[0].desde',
      'preferencias.franjas.domingo[0].hasta',
    ]);
  });

  it('(6) devuelve todos los errores a la vez', () => {
    const e = errores(
      entrada((a) => {
        a.personalidad.nombre = '';
        a.personalidad.terquedad = 9;
        a.personalidad.color = 'rojo';
        a.personalidad.avatar = 'Lucía';
        a.personalidad.muletillas = [];
        a.preferencias.presupuesto_max = -5;
        a.preferencias.energia = 4;
        a.preferencias.franjas.sabado = [{ desde: '18:00', hasta: '10:00' }];
      }),
    );
    expect(e.map((x) => x.campo)).toEqual([
      'personalidad.nombre',
      'personalidad.avatar',
      'personalidad.color',
      'personalidad.terquedad',
      'personalidad.muletillas',
      'preferencias.presupuesto_max',
      'preferencias.energia',
      'preferencias.franjas.sabado[0].hasta',
    ]);
    for (const x of e) expect(x.motivo).toMatch(/^[A-ZÁÉÍÓÚ¿].*\.$/);
    expect(errores(null)).toEqual([{ campo: '(cuerpo)', motivo: 'Faltan los datos del agente.' }]);
    expect(errores({}).map((x) => x.campo)).toEqual(['personalidad', 'preferencias']);
  });

  it('(7) línea roja desconocida o con parámetros fuera de rango, con su índice', () => {
    const e = errores(
      entrada((a) => {
        a.preferencias.lineas_rojas = [
          { tipo: 'sin_coche' },
          { tipo: 'distancia_max', minutos: 0 },
          { tipo: 'volar' } as never,
          { tipo: 'coste_max', euros: -1 },
          { tipo: 'tipos_excluidos', tipos: [] },
          { tipo: 'ambiente_obligatorio', ambiente: 'igual' } as never,
          { tipo: 'sin_coche', extra: 1 } as never,
        ];
      }),
    );
    expect(e.map((x) => x.campo)).toEqual([
      'preferencias.lineas_rojas[1].minutos',
      'preferencias.lineas_rojas[2].tipo',
      'preferencias.lineas_rojas[3].euros',
      'preferencias.lineas_rojas[4].tipos',
      'preferencias.lineas_rojas[5].ambiente',
      'preferencias.lineas_rojas[6].extra',
    ]);
  });

  it('(8) constantes y reglas alineadas con src/contenido/esquemas.ts', () => {
    expect([...INTERESES]).toEqual(Interes.options);
    expect([...TONOS]).toEqual(Tono.options);
    expect(personas).toHaveLength(4);
    for (const p of personas) {
      const r = validarAgente({ plantilla: p.id, personalidad: p.personalidad, preferencias: p.preferencias });
      expect(r.ok, p.id).toBe(true);
      if (!r.ok) continue;
      expect(Personalidad.safeParse(r.valor.personalidad).success).toBe(true);
      expect(Preferencias.safeParse(r.valor.preferencias).success).toBe(true);
    }
    // Variantes: lo que acepta validarAgente lo acepta zod, y lo que rechaza, zod también.
    const variantes: ((a: AgenteEntrada) => void)[] = [
      (a) => (a.personalidad.nombre = 'x'.repeat(40)),
      (a) => (a.personalidad.nombre = 'x'.repeat(41)),
      (a) => (a.personalidad.muletillas = ['a', 'b', 'c', 'd', 'e']),
      (a) => (a.personalidad.muletillas = ['a', 'b', 'c', 'd', 'e', 'f']),
      (a) => (a.personalidad.muletillas = ['m'.repeat(61)]),
      (a) => (a.personalidad.color = '#abcdef'),
      (a) => (a.personalidad.color = '#abcde'),
      (a) => (a.personalidad.avatar = 'a-1'),
      (a) => (a.personalidad.avatar = 'A'),
      (a) => (a.preferencias.presupuesto_max = 0),
      (a) => (a.preferencias.presupuesto_max = 12.5),
      (a) => (a.preferencias.intereses = []),
      (a) => (a.preferencias.intereses = ['playa' as never]),
      (a) => (a.preferencias.energia = 1),
      (a) => (a.preferencias.energia = 0),
      (a) => (a.preferencias.ambiente = 'exterior'),
      (a) => (a.preferencias.ambiente = 'fuera' as never),
      (a) => (a.preferencias.franjas.sabado = []),
      (a) => (a.preferencias.franjas.sabado = [{ desde: '10:00', hasta: '10:00' }]),
      (a) => (a.preferencias.franjas.sabado = [{ desde: '00:00', hasta: '23:59' }]),
      (a) => (a.preferencias.lineas_rojas = []),
      (a) => (a.preferencias.lineas_rojas = [{ tipo: 'coste_max', euros: 0 }]),
      (a) => (a.preferencias.lineas_rojas = [{ tipo: 'distancia_max', minutos: 1.5 }]),
      (a) => (a.preferencias.lineas_rojas = [{ tipo: 'tipos_excluidos', tipos: ['museo'] }]),
      (a) => (a.preferencias.lineas_rojas = [{ tipo: 'tipos_excluidos', tipos: [''] }]),
      (a) => (a.preferencias.lineas_rojas = [{ tipo: 'ambiente_obligatorio', ambiente: 'interior' }]),
      (a) => ((a.personalidad as unknown as Record<string, unknown>).sobra = 1),
      (a) => ((a.preferencias as unknown as Record<string, unknown>).sobra = 1),
    ];
    for (const [i, v] of variantes.entries()) {
      const a = entrada(v);
      const nuestro = validarAgente(a).ok;
      const zod = Personalidad.safeParse(a.personalidad).success && Preferencias.safeParse(a.preferencias).success;
      expect(nuestro, `variante ${i}`).toBe(zod);
    }
    const blanco = agenteEnBlanco();
    expect(errores(blanco)).toEqual([{ campo: 'personalidad.nombre', motivo: 'El nombre es obligatorio.' }]);
    blanco.personalidad.nombre = 'Pepa';
    expect(validarAgente(blanco).ok).toBe(true);
    expect(Personalidad.safeParse(blanco.personalidad).success && Preferencias.safeParse(blanco.preferencias).success).toBe(true);
  });

  it('(9) resumenPreferencias en lenguaje de persona', () => {
    expect(resumenPreferencias(lucia.preferencias)).toBe('Hasta 30 € · cultura, comida, naturaleza · sin coche · a menos de 60 min');
    const sinLineas = { ...lucia.preferencias, presupuesto_max: 12.5, lineas_rojas: [] };
    expect(resumenPreferencias(sinLineas)).toBe('Hasta 12,5 € · cultura, comida, naturaleza');
    for (const p of personas) {
      const r = resumenPreferencias(p.preferencias);
      for (const s of ['presupuesto', 'preferencias', 'lineas_rojas', 'terquedad', 'muletillas', 'token']) expect(r).not.toContain(s);
    }
  });
});

describe('líneas rojas', () => {
  it('cinco tipos con su etiqueta y etiqueta de cada línea con parámetros', () => {
    expect([...TIPOS_LINEA_ROJA]).toEqual(['distancia_max', 'sin_coche', 'tipos_excluidos', 'coste_max', 'ambiente_obligatorio']);
    for (const t of TIPOS_LINEA_ROJA) expect(ETIQUETA_LINEA_ROJA[t].length).toBeGreaterThan(0);
    expect(etiquetaLineaRoja({ tipo: 'sin_coche' })).toBe('Sin coche');
    expect(etiquetaLineaRoja({ tipo: 'distancia_max', minutos: 60 })).toBe('A menos de 60 min');
    expect(etiquetaLineaRoja({ tipo: 'tipos_excluidos', tipos: ['museo'] })).toBe('Sin museo');
    expect(etiquetaLineaRoja({ tipo: 'tipos_excluidos', tipos: ['centro_comercial', 'senderismo'] })).toBe('Sin centro comercial ni senderismo');
    expect(etiquetaLineaRoja({ tipo: 'coste_max', euros: 20 })).toBe('Máx. 20 €');
    expect(etiquetaLineaRoja({ tipo: 'ambiente_obligatorio', ambiente: 'exterior' })).toBe('Solo exterior');
  });
});
