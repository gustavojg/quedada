import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cargarCatalogo } from './cargar.js';

const fuente = JSON.parse(fs.readFileSync(new URL('../../docs/catalog-verificado.json', import.meta.url), 'utf8')) as {
  planes: Array<Record<string, any>>;
};

/** Planes verificados ya entregados en content/catalogo (los restantes van en el followup). */
const IDS_ENTREGADOS = [
  'museo-del-prado',
  'museo-reina-sofia',
  'museo-thyssen-bornemisza',
  'museo-arqueologico-nacional',
  'real-jardin-botanico',
  'parque-del-retiro',
  'templo-de-debod',
  'palacio-real-de-madrid',
  'basilica-san-francisco-el-grande',
  'mercado-de-san-miguel',
  'mercado-de-san-anton',
  'mercado-de-la-cebada',
  'mercado-de-anton-martin',
  'matadero-madrid',
  'parque-el-capricho',
  'faro-de-moncloa',
  'excursion-alcala-de-henares',
  'excursion-aranjuez',
  'zoo-aquarium-madrid',
  'tour-bernabeu',
  'cines-verdi-madrid',
  'cines-renoir-princesa',
  'teatro-espanol',
  'el-rastro',
];

const CAMPOS = [
  'id',
  'nombre',
  'tipo',
  'intereses',
  'como_llegar',
  'trayecto_min',
  'coste_pp',
  'duracion_min',
  'horario',
  'temporada',
  'ambiente',
  'energia',
  'url_oficial',
];

describe('planes verificados entregados', () => {
  const catalogo = new Map<string, any>(cargarCatalogo().map((p) => [p.id, p]));

  it.each(IDS_ENTREGADOS)('%s: cada plan entregado coincide campo a campo con docs/catalog-verificado.json', (id) => {
    const origen = fuente.planes.find((p) => p.id === id);
    expect(origen, id).toBeDefined();
    expect(origen!.estado, id).toBe('verificado');
    expect(fs.existsSync(new URL(`../../content/catalogo/${id}.json`, import.meta.url)), id).toBe(true);
    const plan = catalogo.get(id);
    expect(plan, id).toBeDefined();
    for (const c of CAMPOS) expect(plan[c], `${id}.${c}`).toEqual(origen![c]);
  });

  it.each(IDS_ENTREGADOS)('%s: lleva zona, requiere_coche=false, plan_tipo=false, en_casa=false y revisado_el 2026-11-29', (id) => {
    const plan = catalogo.get(id);
    expect(plan, id).toBeDefined();
    expect(plan.zona.trim().length, id).toBeGreaterThan(0);
    expect(plan.requiere_coche).toBe(false);
    expect(plan.plan_tipo).toBe(false);
    expect(plan.en_casa).toBe(false);
    expect(plan.revisado_el).toBe('2026-11-29');
  });
});
