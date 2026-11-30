import { describe, expect, it } from 'vitest';
import type { PlanFinal } from '../../web/src/lib/mesa-estado.js';
import { cargarCatalogo } from '../contenido/cargar.js';
import { textoWhatsapp } from './whatsapp.js';

const PLAN: PlanFinal = {
  plan_id: 'museo-del-prado',
  dia: 'sabado',
  fecha: '2026-01-03',
  hora_inicio: '11:00',
  duracion_min: 150,
  coste_pp: 15,
  zona: 'Paseo del Prado',
  nombre: 'Museo del Prado',
  como_llegar: 'Metro Banco de España (L2) o Atocha (L1).',
  url_oficial: 'https://www.museodelprado.es/visita-el-museo',
  en_casa: false,
  plan_tipo: false,
  revisado_el: '2026-01-01',
  motivo: 'acuerdo',
  propuesta_id: 'p1',
};

describe('textoWhatsapp', () => {
  it('contiene los cinco apartados con su emoji, en español', () => {
    const t = textoWhatsapp(PLAN);
    expect(t).toContain('🎯 Qué: Museo del Prado');
    expect(t).toContain('📅 Cuándo: Sábado 3 de enero de 2026, 11:00 a 13:30');
    expect(t).toContain('📍 Dónde: Paseo del Prado');
    expect(t).toContain('💶 Cuánto: 15 € por persona');
    expect(t).toContain('🚇 Cómo llegar: Metro Banco de España (L2) o Atocha (L1).');
    expect(t).toContain('https://www.museodelprado.es/visita-el-museo');
  });

  it('el coste lleva «€» también si es gratis', () => {
    expect(textoWhatsapp({ ...PLAN, coste_pp: 0 })).toMatch(/💶 Cuánto: Gratis \(0 €\)/);
    expect(textoWhatsapp({ ...PLAN, coste_pp: 9.8 })).toContain('9,8 € por persona');
  });

  it('un plan tipo da la búsqueda sugerida; uno en casa, ni enlace ni búsqueda', () => {
    const { url_oficial: _u, ...sinUrl } = PLAN;
    expect(textoWhatsapp({ ...sinUrl, plan_tipo: true, busqueda_sugerida: 'bolera cerca de Sol' })).toContain('🔎 Busca: bolera cerca de Sol');
    const casa = textoWhatsapp({ ...sinUrl, en_casa: true });
    expect(casa).not.toContain('http');
    expect(casa).not.toContain('🔎');
  });

  it('sin «IA» ni logos y ≤ 600 caracteres con cualquier plan del catálogo, también combinado', () => {
    const catalogo = cargarCatalogo();
    for (const p of catalogo)
      for (const q of [p, catalogo[0]!]) {
        const plan: PlanFinal = {
          ...PLAN,
          plan_id: p.id,
          ...(q !== p ? { plan_id_2: q.id } : {}),
          nombre: q !== p ? `${p.nombre} y ${q.nombre}` : p.nombre,
          zona: q !== p ? `${p.zona} y ${q.zona}` : p.zona,
          como_llegar: p.como_llegar,
          coste_pp: p.coste_pp + (q !== p ? q.coste_pp : 0),
          en_casa: p.en_casa,
          plan_tipo: p.plan_tipo,
          ...(p.url_oficial ? { url_oficial: p.url_oficial } : { url_oficial: undefined }),
          ...(p.busqueda_sugerida ? { busqueda_sugerida: p.busqueda_sugerida } : {}),
        };
        const t = textoWhatsapp(plan);
        expect([...t].length, p.id).toBeLessThanOrEqual(600);
        expect(t).not.toMatch(/\bIA\b/);
        expect(t.toLowerCase()).not.toContain('logo');
        expect(t).not.toContain('undefined');
      }
  });
});
