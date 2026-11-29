import { Plan } from '../contenido/esquemas.js';

/**
 * SOLO PARA TESTS. Catálogo sintético e inventado: nombres «Plan de prueba …», sin URLs ni precios reales.
 * No es catálogo verificado y no debe copiarse a `content/` ni importarse desde código de producción.
 */

const TODO_EL_ANO = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12];
const DIA_ENTERO = [{ desde: '09:00', hasta: '21:00' }];

/** Plan válido (pasa `Plan`) con los cambios de `parcial`. */
export function planDePrueba(parcial: Partial<Plan> = {}): Plan {
  return Plan.parse({
    id: 'prueba-base',
    nombre: 'Plan de prueba base',
    tipo: 'prueba',
    intereses: ['cultura'],
    zona: 'Zona de prueba',
    como_llegar: 'Transporte de prueba',
    trayecto_min: 20,
    requiere_coche: false,
    coste_pp: 5,
    duracion_min: 60,
    horario: { sabado: DIA_ENTERO, domingo: DIA_ENTERO },
    temporada: TODO_EL_ANO,
    ambiente: 'interior',
    energia: 2,
    plan_tipo: false,
    en_casa: false,
    url_oficial: 'https://example.test/prueba',
    revisado_el: '2026-01-01',
    ...parcial,
  });
}

export const EXTERIOR_BARATO = planDePrueba({
  id: 'prueba-exterior-barato',
  nombre: 'Plan de prueba exterior barato',
  tipo: 'paseo',
  intereses: ['naturaleza', 'tranquilo'],
  coste_pp: 0,
  trayecto_min: 15,
  duracion_min: 120,
  ambiente: 'exterior',
  energia: 2,
  url_oficial: 'https://example.test/exterior',
});

export const INTERIOR_CARO = planDePrueba({
  id: 'prueba-interior-caro',
  nombre: 'Plan de prueba interior caro',
  tipo: 'museo',
  intereses: ['cultura'],
  coste_pp: 25,
  trayecto_min: 40,
  duracion_min: 90,
  horario: {
    sabado: [
      { desde: '10:00', hasta: '14:00' },
      { desde: '16:00', hasta: '20:00' },
    ],
    domingo: [{ desde: '10:00', hasta: '14:00' }],
  },
  ambiente: 'interior',
  energia: 1,
  url_oficial: 'https://example.test/interior',
});

export const PLAN_TIPO = planDePrueba({
  id: 'prueba-plan-tipo',
  nombre: 'Plan de prueba tipo',
  tipo: 'mercadillo',
  intereses: ['comida'],
  coste_pp: 8,
  trayecto_min: 25,
  duracion_min: 90,
  horario: { sabado: [{ desde: '09:00', hasta: '14:00' }], domingo: [] },
  ambiente: 'exterior',
  energia: 2,
  plan_tipo: true,
  url_oficial: undefined,
  busqueda_sugerida: 'plan de prueba cerca',
});

export const EN_CASA = planDePrueba({
  id: 'prueba-en-casa',
  nombre: 'Plan de prueba en casa',
  tipo: 'juegos',
  intereses: ['tranquilo'],
  coste_pp: 3,
  trayecto_min: 0,
  duracion_min: 120,
  horario: { sabado: [{ desde: '17:00', hasta: '23:00' }], domingo: [{ desde: '17:00', hasta: '22:00' }] },
  ambiente: 'interior',
  energia: 1,
  en_casa: true,
  url_oficial: undefined,
});

export const FUERA_DE_TEMPORADA = planDePrueba({
  id: 'prueba-verano',
  nombre: 'Plan de prueba de verano',
  tipo: 'piscina',
  intereses: ['deporte'],
  coste_pp: 6,
  trayecto_min: 30,
  duracion_min: 180,
  temporada: [6, 7, 8],
  ambiente: 'exterior',
  energia: 3,
  url_oficial: 'https://example.test/verano',
});

export const CATALOGO_PRUEBA: Plan[] = [EXTERIOR_BARATO, INTERIOR_CARO, PLAN_TIPO, EN_CASA, FUERA_DE_TEMPORADA];
